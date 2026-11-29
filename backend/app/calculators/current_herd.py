"""Rodeo actual: terneras de reposición, termómetro, rodeo de cría máximo y
Mi rodeo ajustado al campo.

Los rodeos son cabezas por código de categoría.
"""

import math
from collections.abc import Callable, Mapping
from dataclasses import dataclass

from app.calculators.max_breeding_herd import (
    CategoryEquivalents,
    HerdParameters,
    MaxBreedingHerd,
    annual_equivalents,
    calculate_max_breeding_herd,
    exceeds_limit,
    replacement_calves,
    replacement_rate_for_calculation,
    round_half_up,
    weaned_calves,
)
from app.calculators.water import CategoryWater, herd_litres
from app.models.enums import LoadStatus

# Códigos fijos de las categorías con reglas propias
COW = "cow"
BULL = "bull"
CALF = "calf"


def load_status(
    current_cow_equivalents: float,
    max_cow_equivalents: float,
    below_cow_equivalents: float,
) -> LoadStatus:
    """Ubica la carga en EV con la tolerancia de punto flotante del ajuste."""
    if exceeds_limit(current_cow_equivalents, max_cow_equivalents):
        return LoadStatus.ABOVE
    if exceeds_limit(below_cow_equivalents, current_cow_equivalents):
        return LoadStatus.BELOW
    return LoadStatus.WITHIN


def load_lower_bound(max_cow_equivalents: float, threshold: float) -> float:
    """EV por debajo de los cuales la carga queda por debajo en el termómetro: el
    rodeo máximo por el umbral."""
    return max_cow_equivalents * threshold


@dataclass(frozen=True)
class ScaledHerd:
    """Mi rodeo ajustado al campo: cabezas por código de categoría y sus EV."""

    quantities: dict[str, int]
    cow_equivalents: float


def herd_total(herd: Mapping[str, int], per_head: Mapping[str, float]) -> float:
    """Suma de las cabezas por el valor por cabeza de su categoría.

    Sirve para los EV y para los litros por día.
    """
    return sum(quantity * per_head[code] for code, quantity in herd.items())


def herd_with_calves(
    herd: Mapping[str, int],
    *,
    replacement_rate: float,
    weaning_rate: float,
    parameters: HerdParameters,
) -> dict[str, int]:
    """El rodeo con las terneras de reposición que salen de sus vacas."""
    female_share = parameters.weaned_calf_female_share
    rate, _ = replacement_rate_for_calculation(
        replacement_rate, weaning_rate, female_share
    )
    cows = herd.get(COW, 0)
    _, weaned_females = weaned_calves(cows, weaning_rate, female_share)
    return {**herd, CALF: replacement_calves(cows, rate, weaned_females)}


def scale_herd(
    *,
    loaded: Mapping[str, int],
    limit_cow_equivalents: float,
    replacement_rate: float,
    weaning_rate: float,
    parameters: HerdParameters,
    cow_equivalents: Mapping[str, float],
    fits: Callable[[Mapping[str, int]], bool] | None = None,
) -> ScaledHerd | None:
    """Mi rodeo ajustado al campo: el rodeo cargado escalado hasta el límite.

    Parte de las vacas que llenan el límite solas, redondeando hacia arriba para
    que el error de punto flotante no deje afuera la última vaca.
    Las demás categorías cargadas se escalan en la misma proporción que las
    vacas, redondeando al entero más cercano, con al menos un toro si se
    cargaron toros. Las terneras de reposición salen de las vacas. Si el rodeo
    se pasa del límite o no cumple fits (por ejemplo, los litros de verano),
    baja una vaca por vez. Devuelve None si no entra ni una vaca con su parte
    de los demás animales.
    """
    loaded_cows = loaded.get(COW, 0)
    if loaded_cows <= 0:
        raise ValueError("Sin vacas no se ajusta el rodeo.")

    cows = math.ceil(limit_cow_equivalents / cow_equivalents[COW])
    while cows >= 1:
        # Producto entero antes de dividir: los casos de media cabeza
        # redondean exacto
        herd = {
            code: round_half_up(quantity * cows / loaded_cows)
            for code, quantity in loaded.items()
        }
        if loaded.get(BULL, 0) > 0:
            herd[BULL] = max(1, herd[BULL])
        herd = herd_with_calves(
            herd,
            replacement_rate=replacement_rate,
            weaning_rate=weaning_rate,
            parameters=parameters,
        )
        total = herd_total(herd, cow_equivalents)
        if not exceeds_limit(total, limit_cow_equivalents) and (
            fits is None or fits(herd)
        ):
            return ScaledHerd(quantities=herd, cow_equivalents=total)
        cows -= 1
    return None


@dataclass(frozen=True)
class CowHerd:
    """Datos de un rodeo con vacas para sumar las terneras de reposición y armar
    el rodeo de cría máximo y Mi rodeo ajustado al campo."""

    replacement_rate: float
    weaning_rate: float
    early_weaning: bool
    parameters: HerdParameters
    equivalents: CategoryEquivalents
    # Litros por cabeza de cada estación, según el calendario del rodeo
    summer: CategoryWater
    winter: CategoryWater


@dataclass(frozen=True)
class PerHead:
    """EV y litros por día de verano y de invierno por cabeza, por código de
    categoría."""

    cow_equivalents: dict[str, float]
    summer_l_day: dict[str, float]
    winter_l_day: dict[str, float]


@dataclass(frozen=True)
class CowHerdResults:
    """Rodeo de cría máximo y Mi rodeo ajustado al campo de un rodeo con vacas.

    max_breeding_herd vale None si el campo no alcanza para una vaca con su
    toro, y scaled_herd, si no entra ni una vaca con su parte de los demás
    animales.
    """

    max_breeding_herd: MaxBreedingHerd | None
    scaled_herd: ScaledHerd | None
    # Si la reposición pide más terneras que las hembras destetadas
    replacement_exceeds_females: bool


def per_head_values(category_values: PerHead, cow_herd: CowHerd | None) -> PerHead:
    """EV y litros por cabeza de cada categoría.

    category_values trae los valores de la tabla de categorías. Con vacas, las
    terneras de reposición van con su EV anual y con los litros de cada
    estación según el calendario.
    """
    if cow_herd is None:
        return category_values
    calf_ev, _ = annual_equivalents(
        cow_herd.early_weaning, cow_herd.parameters, cow_herd.equivalents
    )
    return PerHead(
        cow_equivalents=category_values.cow_equivalents | {CALF: calf_ev},
        summer_l_day=category_values.summer_l_day | {CALF: cow_herd.summer.calf},
        winter_l_day=category_values.winter_l_day | {CALF: cow_herd.winter.calf},
    )


def current_herd(loaded: dict[str, int], cow_herd: CowHerd | None) -> dict[str, int]:
    """Rodeo actual: los animales cargados y, si hay vacas, sus terneras de
    reposición."""
    if cow_herd is None:
        return loaded
    return herd_with_calves(
        loaded,
        replacement_rate=cow_herd.replacement_rate,
        weaning_rate=cow_herd.weaning_rate,
        parameters=cow_herd.parameters,
    )


def cow_herd_results(
    herd: CowHerd,
    *,
    loaded: Mapping[str, int],
    per_head: PerHead,
    pasture_limit: float,
    max_cow_equivalents: float,
    refill_l_day: float | None,
) -> CowHerdResults:
    """Rodeo de cría máximo y Mi rodeo ajustado al campo de un rodeo con vacas.

    El rodeo de cría parte del límite por pasto y Mi rodeo ajustado, del rodeo
    máximo. Con litros cargados, ninguno de los dos puede pasarse del agua de
    verano.
    """
    _, exceeds = replacement_rate_for_calculation(
        herd.replacement_rate,
        herd.weaning_rate,
        herd.parameters.weaned_calf_female_share,
    )
    breeding = calculate_max_breeding_herd(
        limit_cow_equivalents=pasture_limit,
        replacement_rate=herd.replacement_rate,
        weaning_rate=herd.weaning_rate,
        early_weaning=herd.early_weaning,
        parameters=herd.parameters,
        equivalents=herd.equivalents,
        fits=(
            None
            if refill_l_day is None
            else lambda candidate: herd_litres(candidate, herd.summer) <= refill_l_day
        ),
    )
    scaled = scale_herd(
        loaded=loaded,
        limit_cow_equivalents=max_cow_equivalents,
        replacement_rate=herd.replacement_rate,
        weaning_rate=herd.weaning_rate,
        parameters=herd.parameters,
        cow_equivalents=per_head.cow_equivalents,
        fits=(
            None
            if refill_l_day is None
            else lambda candidate: (
                herd_total(candidate, per_head.summer_l_day) <= refill_l_day
            )
        ),
    )
    return CowHerdResults(
        max_breeding_herd=breeding,
        scaled_herd=scaled,
        replacement_exceeds_females=exceeds,
    )
