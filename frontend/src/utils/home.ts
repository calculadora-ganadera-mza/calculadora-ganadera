import type { CarryingCapacityResult } from '@/api/carryingCapacity'
import type { Herd } from '@/api/herds'
import type { ProductionUnit } from '@/api/productionUnits'
import type { Scenario, Season } from '@/api/scenarios'
import { oneDecimal } from './format'

// Qué le falta a un sector para calcular su carga, en el orden en que se carga
export type SectorGap = 'water' | 'herd' | 'rainfall'

export function sectorGap(
  unit: ProductionUnit,
  herd: Herd | undefined,
  season: Season,
): SectorGap | null {
  // Sin aguadas no hay superficie aprovechable
  if (unit.usable_area_ha <= 0) return 'water'
  if (!herd) return 'herd'
  if (!season.rainfall_mm) return 'rainfall'
  return null
}

export const GAP_LABELS: Record<SectorGap, { missing: string; action: string }> = {
  water: { missing: 'Faltan las aguadas', action: 'Ubicar aguadas' },
  herd: { missing: 'Falta el rodeo', action: 'Cargar rodeo' },
  rainfall: { missing: 'Falta la lluvia', action: 'Cargar lluvia' },
}

export const LOAD_LABELS = { below: 'Por debajo', within: 'Dentro', above: 'Por encima' }

// Frase corta de la carga: cuánto se pasa o cuánto falta para el rodeo máximo
export function loadSummary(result: CarryingCapacityResult): string {
  const current = result.load_thermometer.current_cow_equivalents
  const max = result.max_herd.cow_equivalents
  const difference = oneDecimal.format(Math.abs(current - max))
  if (result.load_thermometer.status === 'above') {
    return `Hay ${difference} EV más de lo que soporta`
  }
  if (result.load_thermometer.status === 'below') {
    return `Entran ${difference} EV más`
  }
  return 'Dentro de lo que soporta'
}

// Parte del rodeo máximo que ocupa el rodeo actual, en %
export function loadPercent(result: CarryingCapacityResult): number {
  return Math.round(
    (result.load_thermometer.current_cow_equivalents / result.max_herd.cow_equivalents) * 100,
  )
}

// Paso de «Para empezar» en el que está alguien nuevo (1 a 5)
export function currentStep(
  scenario: Scenario | undefined,
  units: ProductionUnit[],
  herds: Herd[],
  season: Season | undefined,
): number {
  if (!scenario) return 1
  if (units.length === 0) return 2
  if (units.every((unit) => unit.usable_area_ha <= 0)) return 3
  if (herds.length === 0 || !season?.rainfall_mm) return 4
  return 5
}
