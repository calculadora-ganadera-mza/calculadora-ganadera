from datetime import date

from sqlalchemy import Float, Select, select, update
from sqlalchemy.orm import Session

from app.exceptions.carrying_capacity import (
    CalculationNotFoundError,
    SeasonNotFoundError,
    UnsupportedSeasonUpdateError,
)
from app.exceptions.herds import UnitNotFoundError
from app.models import CarryingCapacityCalculation, ProductionUnit, Scenario, Season
from app.models.enums import CalculationKind
from app.schemas.carrying_capacity import (
    CarryingCapacityCalculationCreate,
    CarryingCapacityCalculationRead,
    CarryingCapacityCalculationSummaryRead,
)
from app.services.carrying_capacity import calculate_with_references
from app.services.herds import check_breeding_in_season
from app.services.production_units import get_user_unit


def _join_names[*Ts](query: Select[*Ts]) -> Select[*Ts]:
    """Suma a una consulta de cálculos los joins con el escenario, el sector y la
    campaña, de donde salen sus nombres y fechas."""
    return (
        query.join(Scenario, CarryingCapacityCalculation.scenario_id == Scenario.id)
        .join(
            ProductionUnit,
            CarryingCapacityCalculation.production_unit_id == ProductionUnit.id,
        )
        .join(Season, CarryingCapacityCalculation.season_id == Season.id)
    )


def _calculation_read(
    calculation: CarryingCapacityCalculation,
    *,
    scenario_name: str,
    production_unit_name: str,
    season_start_date: date,
    season_end_date: date,
) -> CarryingCapacityCalculationRead:
    return CarryingCapacityCalculationRead(
        id=calculation.id,
        production_unit_id=calculation.production_unit_id,
        season_id=calculation.season_id,
        scenario_name=scenario_name,
        production_unit_name=production_unit_name,
        season_start_date=season_start_date,
        season_end_date=season_end_date,
        kind=calculation.kind,
        created_at=calculation.created_at,
        season_updated=calculation.season_updated,
        input=calculation.input,
        reference_values=calculation.reference_values,
        result=calculation.result,
    )


def save_calculation(
    session: Session,
    user_id: int,
    unit_id: int,
    data: CarryingCapacityCalculationCreate,
) -> CarryingCapacityCalculationRead:
    """Vuelve a calcular con los datos recibidos y guarda el resultado.

    Si se guarda como resultado de la campaña, el resultado previo del mismo
    sector y campaña pasa a ser una simulación.
    """
    if data.update_season:
        raise UnsupportedSeasonUpdateError(
            "Actualizar la campaña desde el cálculo todavía no está disponible."
        )
    unit = get_user_unit(session, user_id, unit_id, for_update=True)
    if unit is None:
        raise UnitNotFoundError("Sector no encontrado.")
    season = session.get(Season, data.season_id)
    if season is None or season.scenario_id != unit.scenario_id:
        raise SeasonNotFoundError("Campaña no encontrada.")
    check_breeding_in_season(data.input, season)
    scenario_name = session.scalars(
        select(Scenario.name).where(Scenario.id == unit.scenario_id)
    ).one()

    result, reference_values = calculate_with_references(session, unit.id, data.input)

    if data.kind == CalculationKind.RESULT:
        session.execute(
            update(CarryingCapacityCalculation)
            .where(
                CarryingCapacityCalculation.production_unit_id == unit.id,
                CarryingCapacityCalculation.season_id == season.id,
                CarryingCapacityCalculation.kind == CalculationKind.RESULT,
            )
            .values(kind=CalculationKind.SIMULATION)
        )
        session.flush()

    calculation = CarryingCapacityCalculation(
        scenario_id=unit.scenario_id,
        season_id=season.id,
        production_unit_id=unit.id,
        kind=data.kind,
        season_updated=False,
        input=data.input.model_dump(mode="json"),
        reference_values=reference_values.model_dump(mode="json"),
        result=result.model_dump(mode="json"),
    )
    session.add(calculation)
    session.flush()
    session.refresh(calculation)
    return _calculation_read(
        calculation,
        scenario_name=scenario_name,
        production_unit_name=unit.name,
        season_start_date=season.start_date,
        season_end_date=season.end_date,
    )


def list_calculations(
    session: Session,
    user_id: int,
    unit_id: int,
    *,
    season_id: int | None = None,
) -> list[CarryingCapacityCalculationRead]:
    """Cálculos guardados del sector, del más reciente al más antiguo."""
    if get_user_unit(session, user_id, unit_id) is None:
        raise UnitNotFoundError("Sector no encontrado.")
    query = _join_names(
        select(
            CarryingCapacityCalculation,
            Scenario.name,
            ProductionUnit.name,
            Season.start_date,
            Season.end_date,
        )
    ).where(CarryingCapacityCalculation.production_unit_id == unit_id)
    if season_id is not None:
        query = query.where(CarryingCapacityCalculation.season_id == season_id)
    query = query.order_by(
        CarryingCapacityCalculation.created_at.desc(),
        CarryingCapacityCalculation.id.desc(),
    )
    return [
        _calculation_read(
            calc,
            scenario_name=scenario_name,
            production_unit_name=unit_name,
            season_start_date=start_date,
            season_end_date=end_date,
        )
        for calc, scenario_name, unit_name, start_date, end_date in session.execute(
            query
        ).all()
    ]


def list_user_calculations(
    session: Session, user_id: int
) -> list[CarryingCapacityCalculationSummaryRead]:
    """Historial liviano de todos los cálculos guardados del usuario."""
    rows = session.execute(
        _join_names(
            select(
                CarryingCapacityCalculation.id,
                CarryingCapacityCalculation.production_unit_id,
                CarryingCapacityCalculation.season_id,
                Scenario.name.label("scenario_name"),
                ProductionUnit.name.label("production_unit_name"),
                Season.start_date.label("season_start_date"),
                Season.end_date.label("season_end_date"),
                CarryingCapacityCalculation.kind,
                CarryingCapacityCalculation.created_at,
                CarryingCapacityCalculation.input["rainfall_mm"]
                .astext.cast(Float)
                .label("rainfall_mm"),
                CarryingCapacityCalculation.result[
                    "carrying_capacity_ha_per_cow_equivalent"
                ]
                .astext.cast(Float)
                .label("carrying_capacity_ha_per_cow_equivalent"),
                CarryingCapacityCalculation.result["max_herd"]["cow_equivalents"]
                .astext.cast(Float)
                .label("max_herd_cow_equivalents"),
            )
        )
        .where(Scenario.user_id == user_id)
        .order_by(
            CarryingCapacityCalculation.created_at.desc(),
            CarryingCapacityCalculation.id.desc(),
        )
    ).mappings()
    return [CarryingCapacityCalculationSummaryRead(**row) for row in rows]


def get_user_calculation(
    session: Session, user_id: int, calculation_id: int
) -> CarryingCapacityCalculationRead:
    """Un cálculo guardado, solo si pertenece a un establecimiento del usuario."""
    row = session.execute(
        _join_names(
            select(
                CarryingCapacityCalculation,
                Scenario.name,
                ProductionUnit.name,
                Season.start_date,
                Season.end_date,
            )
        ).where(
            CarryingCapacityCalculation.id == calculation_id,
            Scenario.user_id == user_id,
        )
    ).one_or_none()
    if row is None:
        raise CalculationNotFoundError("Cálculo no encontrado.")
    calc, scenario_name, unit_name, start_date, end_date = row
    return _calculation_read(
        calc,
        scenario_name=scenario_name,
        production_unit_name=unit_name,
        season_start_date=start_date,
        season_end_date=end_date,
    )


def delete_calculation(session: Session, user_id: int, calculation_id: int) -> None:
    """Elimina un cálculo guardado del usuario."""
    calculation = session.scalar(
        select(CarryingCapacityCalculation)
        .join(Scenario, CarryingCapacityCalculation.scenario_id == Scenario.id)
        .where(
            CarryingCapacityCalculation.id == calculation_id,
            Scenario.user_id == user_id,
        )
    )
    if calculation is None:
        raise CalculationNotFoundError("Cálculo no encontrado.")
    session.delete(calculation)
    session.flush()
