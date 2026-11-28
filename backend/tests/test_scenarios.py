from datetime import date

import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError
from sqlalchemy import select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.dates import today
from app.exceptions.scenarios import InvalidFirstSeasonYearError, SeasonExistsError
from app.main import app
from app.models import Parameter, Scenario, Season, User
from app.schemas.scenario import ScenarioCreate
from app.services.scenarios import (
    create_scenario,
    create_season,
    current_season_id,
    current_season_start_year,
    first_season_years,
    get_season_start_month,
    season_dates,
    years_text,
)

client = TestClient(app)

# 5 de noviembre de 2026: la campaña actual arrancó en julio de 2026
TODAY = date(2026, 11, 5)


# Fechas de las campañas


def test_season_goes_from_july_to_june():
    assert season_dates(2026, 7) == (date(2026, 7, 1), date(2027, 6, 30))


def test_season_starting_in_january_ends_in_december():
    assert season_dates(2026, 1) == (date(2026, 1, 1), date(2026, 12, 31))


@pytest.mark.parametrize(
    ("today", "expected"),
    [
        (date(2026, 7, 1), 2026),
        (date(2026, 11, 5), 2026),
        (date(2027, 3, 1), 2026),
        (date(2027, 6, 30), 2026),
    ],
)
def test_current_season_start_year(today: date, expected: int):
    assert current_season_start_year(today, 7) == expected


def test_first_season_years_are_current_and_two_next():
    assert first_season_years(TODAY, 7) == [2026, 2027, 2028]


def test_years_text():
    assert years_text([2026, 2027, 2028]) == "2026, 2027 o 2028"


def test_season_start_month_comes_from_parameter(session: Session):
    assert get_season_start_month(session) == 7


# Campaña actual


def season(id_: int, start_year: int) -> Season:
    start, end = season_dates(start_year, 7)
    return Season(id=id_, start_date=start, end_date=end)


def test_current_season_is_the_one_containing_today():
    seasons = [season(1, 2025), season(2, 2026), season(3, 2027)]

    assert current_season_id(seasons, TODAY) == 2


def test_current_season_is_the_closest_when_none_contains_today():
    seasons = [season(1, 2027), season(2, 2028)]

    assert current_season_id(seasons, TODAY) == 1


def test_current_season_without_seasons():
    assert current_season_id([], TODAY) is None


# Crear el establecimiento


def test_create_scenario_creates_its_first_season(session: Session, user: User):
    scenario, season = create_scenario(session, user.id, "La Aguada", 2027, TODAY)

    assert scenario.user_id == user.id
    assert scenario.name == "La Aguada"
    seasons = session.scalars(
        select(Season).where(Season.scenario_id == scenario.id)
    ).all()
    assert seasons == [season]
    assert (season.start_date, season.end_date) == (date(2027, 7, 1), date(2028, 6, 30))


def test_first_scenario_is_main_and_the_next_ones_are_not(session: Session, user: User):
    first, _ = create_scenario(session, user.id, "La Aguada", 2026, TODAY)
    second, _ = create_scenario(session, user.id, "El Puesto", 2026, TODAY)

    assert first.is_main is True
    assert second.is_main is False


def test_only_one_main_scenario_per_user(session: Session, user: User):
    create_scenario(session, user.id, "La Aguada", 2026, TODAY)

    with (
        pytest.raises(IntegrityError, match="uq_scenario_main_per_user"),
        session.begin_nested(),
    ):
        session.add(Scenario(user_id=user.id, name="Otro principal", is_main=True))


@pytest.mark.parametrize("year", [2025, 2029])
def test_create_scenario_rejects_year_out_of_range(
    session: Session, user: User, year: int
):
    with pytest.raises(
        InvalidFirstSeasonYearError, match="tiene que ser 2026, 2027 o 2028"
    ):
        create_scenario(session, user.id, "La Aguada", year, TODAY)


def test_scenario_name_is_trimmed():
    data = ScenarioCreate(name="  La Aguada  ", first_season_start_year=2026)

    assert data.name == "La Aguada"


@pytest.mark.parametrize("name", ["   ", "x" * 101])
def test_scenario_name_must_have_1_to_100_characters(name: str):
    with pytest.raises(ValidationError):
        ScenarioCreate(name=name, first_season_start_year=2026)


# Rutas


def test_register_scenario(api: TestClient):
    year = current_season_start_year(today(), 7)

    response = api.post(
        "/scenarios", json={"name": " La Aguada ", "first_season_start_year": year}
    )

    assert response.status_code == 201
    body = response.json()
    assert body == {"id": body["id"], "name": "La Aguada", "is_main": True}


def test_register_scenario_rejects_year_out_of_range(api: TestClient):
    year = current_season_start_year(today(), 7) + 3

    response = api.post(
        "/scenarios", json={"name": "La Aguada", "first_season_start_year": year}
    )

    assert response.status_code == 422
    assert "tiene que ser" in response.json()["detail"]


def test_register_scenario_rejects_blank_name(api: TestClient):
    year = current_season_start_year(today(), 7)

    response = api.post(
        "/scenarios", json={"name": "  ", "first_season_start_year": year}
    )

    assert response.status_code == 422


def test_list_scenarios_shows_only_the_users_own_in_creation_order(
    api: TestClient, session: Session, user: User, other_user: User
):
    create_scenario(session, other_user.id, "Ajeno", 2026, TODAY)
    create_scenario(session, user.id, "La Aguada", 2026, TODAY)
    create_scenario(session, user.id, "El Puesto", 2026, TODAY)

    response = api.get("/scenarios")

    assert response.status_code == 200
    assert [(s["name"], s["is_main"]) for s in response.json()] == [
        ("La Aguada", True),
        ("El Puesto", False),
    ]


def test_list_seasons_of_a_scenario(api: TestClient, session: Session, user: User):
    year = current_season_start_year(today(), 7)
    scenario, _ = create_scenario(session, user.id, "La Aguada", year, today())

    response = api.get(f"/scenarios/{scenario.id}/seasons")

    assert response.status_code == 200
    [season] = response.json()
    assert season["start_year"] == year
    assert season["start_date"] == f"{year}-07-01"
    assert season["end_date"] == f"{year + 1}-06-30"
    assert season["rainfall_mm"] is None
    assert season["is_current"] is True


def test_list_seasons_of_another_users_scenario_is_not_found(
    api: TestClient, session: Session, other_user: User
):
    scenario, _ = create_scenario(session, other_user.id, "Ajeno", 2026, TODAY)

    response = api.get(f"/scenarios/{scenario.id}/seasons")

    assert response.status_code == 404
    assert response.json() == {"detail": "Establecimiento no encontrado."}


def test_first_season_years_endpoint(api: TestClient):
    response = api.get("/scenarios/first-season-years")

    assert response.status_code == 200
    options = response.json()
    current = current_season_start_year(today(), 7)
    assert [option["start_year"] for option in options] == [
        current,
        current + 1,
        current + 2,
    ]
    assert options[0]["start_date"] == f"{current}-07-01"
    assert options[0]["end_date"] == f"{current + 1}-06-30"


# Campañas nuevas (#21)


def test_add_the_next_season(api: TestClient, session: Session, user: User):
    scenario, _ = create_scenario(session, user.id, "La Aguada", 2026, TODAY)

    response = api.post(f"/scenarios/{scenario.id}/seasons", json={"start_year": 2027})

    assert response.status_code == 201
    season = response.json()
    assert (season["start_year"], season["start_date"], season["end_date"]) == (
        2027,
        "2027-07-01",
        "2028-06-30",
    )
    assert season["rainfall_mm"] is None
    listed = api.get(f"/scenarios/{scenario.id}/seasons").json()
    assert [s["start_year"] for s in listed] == [2026, 2027]


def test_a_new_season_starts_without_herds(
    api: TestClient, session: Session, user: User
):
    scenario, _ = create_scenario(session, user.id, "La Aguada", 2026, TODAY)

    season = api.post(
        f"/scenarios/{scenario.id}/seasons", json={"start_year": 2027}
    ).json()

    assert api.get(f"/seasons/{season['id']}/herds").json() == []


def test_a_season_year_cannot_be_repeated(
    api: TestClient, session: Session, user: User
):
    scenario, _ = create_scenario(session, user.id, "La Aguada", 2026, TODAY)

    response = api.post(f"/scenarios/{scenario.id}/seasons", json={"start_year": 2026})

    assert response.status_code == 409
    assert response.json() == {
        "detail": "El establecimiento ya tiene una campaña para ese año."
    }


def test_a_season_overlapping_after_changing_the_start_month_is_a_conflict(
    api: TestClient, session: Session, user: User
):
    # La campaña 2026 va de julio de 2026 a junio de 2027. Si el mes de inicio
    # pasa a enero, la campaña 2027 (enero a diciembre de 2027) se cruza con ella.
    scenario, _ = create_scenario(session, user.id, "La Aguada", 2026, TODAY)
    session.execute(
        update(Parameter).where(Parameter.key == "season_start_month").values(value=1)
    )

    response = api.post(f"/scenarios/{scenario.id}/seasons", json={"start_year": 2027})

    assert response.status_code == 409


def test_a_rejected_season_leaves_the_session_usable(session: Session, user: User):
    # El error de la base queda dentro del savepoint: después se puede seguir
    # usando la misma sesión, por ejemplo para crear otro año.
    scenario, _ = create_scenario(session, user.id, "La Aguada", 2026, TODAY)

    with pytest.raises(SeasonExistsError):
        create_season(session, scenario.id, 2026)
    season = create_season(session, scenario.id, 2027)

    assert season.start_date == date(2027, 7, 1)


def test_the_api_also_accepts_earlier_years(
    api: TestClient, session: Session, user: User
):
    # El contrato acepta cualquier año que falte; Mi campo solo ofrece los
    # posteriores y el historial (#24), los anteriores.
    scenario, _ = create_scenario(session, user.id, "La Aguada", 2026, TODAY)

    response = api.post(f"/scenarios/{scenario.id}/seasons", json={"start_year": 2024})

    assert response.status_code == 201


@pytest.mark.parametrize("year", [0, 9999])
def test_season_year_out_of_range_is_rejected(
    api: TestClient, session: Session, user: User, year: int
):
    scenario, _ = create_scenario(session, user.id, "La Aguada", 2026, TODAY)

    response = api.post(f"/scenarios/{scenario.id}/seasons", json={"start_year": year})

    assert response.status_code == 422


def test_add_season_to_another_users_scenario_is_not_found(
    api: TestClient, session: Session, other_user: User
):
    scenario, _ = create_scenario(session, other_user.id, "Ajeno", 2026, TODAY)

    response = api.post(f"/scenarios/{scenario.id}/seasons", json={"start_year": 2027})

    assert response.status_code == 404


def test_register_second_scenario_is_not_main(api: TestClient):
    year = current_season_start_year(today(), 7)

    first = api.post(
        "/scenarios", json={"name": "La Aguada", "first_season_start_year": year}
    )
    second = api.post(
        "/scenarios", json={"name": "El Puesto", "first_season_start_year": year}
    )

    assert first.status_code == 201
    assert second.status_code == 201
    assert first.json()["is_main"] is True
    assert second.json()["is_main"] is False


def test_mark_another_scenario_as_main_unsets_the_previous_one(
    api: TestClient, session: Session, user: User
):
    first, _ = create_scenario(session, user.id, "La Aguada", 2026, TODAY)
    second, _ = create_scenario(session, user.id, "El Puesto", 2026, TODAY)

    response = api.patch(f"/scenarios/{second.id}", json={"is_main": True})

    assert response.status_code == 200
    assert response.json() == {"id": second.id, "name": "El Puesto", "is_main": True}
    listed = api.get("/scenarios").json()
    assert [(s["id"], s["is_main"]) for s in listed] == [
        (first.id, False),
        (second.id, True),
    ]


def test_mark_already_main_scenario_as_main_keeps_it_main(
    api: TestClient, session: Session, user: User
):
    first, _ = create_scenario(session, user.id, "La Aguada", 2026, TODAY)

    response = api.patch(f"/scenarios/{first.id}", json={"is_main": True})

    assert response.status_code == 200
    assert response.json() == {"id": first.id, "name": "La Aguada", "is_main": True}


def test_rename_scenario_and_mark_as_main(
    api: TestClient, session: Session, user: User
):
    first, _ = create_scenario(session, user.id, "La Aguada", 2026, TODAY)
    second, _ = create_scenario(session, user.id, "El Puesto", 2026, TODAY)

    response = api.patch(
        f"/scenarios/{second.id}", json={"name": "  San José  ", "is_main": True}
    )

    assert response.status_code == 200
    assert response.json() == {"id": second.id, "name": "San José", "is_main": True}
    listed = api.get("/scenarios").json()
    assert [(s["id"], s["name"], s["is_main"]) for s in listed] == [
        (first.id, "La Aguada", False),
        (second.id, "San José", True),
    ]


def test_rename_scenario_does_not_change_is_main(
    api: TestClient, session: Session, user: User
):
    first, _ = create_scenario(session, user.id, "La Aguada", 2026, TODAY)
    second, _ = create_scenario(session, user.id, "El Puesto", 2026, TODAY)

    response = api.patch(f"/scenarios/{second.id}", json={"name": "San José"})

    assert response.status_code == 200
    assert response.json() == {"id": second.id, "name": "San José", "is_main": False}
    listed = api.get("/scenarios").json()
    assert [(s["id"], s["is_main"]) for s in listed] == [
        (first.id, True),
        (second.id, False),
    ]


@pytest.mark.parametrize(
    "payload",
    [
        {},
        {"is_main": False},
        {"is_main": None},
        {"name": None},
        {"name": "   "},
        {"name": "x" * 101},
        {"name": "Válido", "is_main": None},
        {"name": None, "is_main": True},
    ],
)
def test_patch_scenario_rejects_invalid_payloads(
    api: TestClient, session: Session, user: User, payload: dict
):
    scenario, _ = create_scenario(session, user.id, "La Aguada", 2026, TODAY)

    response = api.patch(f"/scenarios/{scenario.id}", json=payload)

    assert response.status_code == 422


def test_patch_another_users_scenario_is_not_found(
    api: TestClient, session: Session, user: User, other_user: User
):
    own, _ = create_scenario(session, user.id, "Mío", 2026, TODAY)
    foreign, _ = create_scenario(session, other_user.id, "Ajeno", 2026, TODAY)

    response = api.patch(f"/scenarios/{foreign.id}", json={"is_main": True})

    assert response.status_code == 404
    assert response.json() == {"detail": "Establecimiento no encontrado."}
    assert session.get(Scenario, own.id).is_main is True


@pytest.mark.parametrize(
    ("method", "path"),
    [
        ("get", "/scenarios"),
        ("post", "/scenarios"),
        ("patch", "/scenarios/1"),
        ("get", "/scenarios/1/seasons"),
        ("get", "/scenarios/first-season-years"),
        ("post", "/scenarios/1/seasons"),
    ],
)
def test_routes_require_login(method: str, path: str):
    response = client.request(
        method, path, json={"name": "x", "first_season_start_year": 2026}
    )

    assert response.status_code == 401
