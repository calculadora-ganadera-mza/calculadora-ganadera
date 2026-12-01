import { describe, expect, it } from 'vitest'
import type { CarryingCapacityResult } from '@/api/carryingCapacity'
import type { Herd } from '@/api/herds'
import { currentStep, loadPercent, loadSummary, sectorGap } from '../home'

const UNIT = {
  id: 1,
  name: 'Potrero Norte',
  area_ha: 100,
  usable_area_ha: 60,
  refill_l_day: 4000,
  polygon: { type: 'Polygon' as const, coordinates: [] },
}
const SEASON = {
  id: 12,
  start_year: 2026,
  start_date: '2026-07-01',
  end_date: '2027-06-30',
  rainfall_mm: 300,
  is_current: true,
}
const HERD = { id: 3, season_id: 12, production_unit_id: 1 } as Herd

// Solo los datos del resultado que usa el inicio
function result(status: 'below' | 'within' | 'above', current: number, max: number) {
  return {
    load_thermometer: { status, current_cow_equivalents: current, below_cow_equivalents: 50 },
    max_herd: { cow_equivalents: max, limited_by: 'pasture' },
  } as CarryingCapacityResult
}

describe('sectorGap', () => {
  it('pide lo que falta en el orden en que se carga', () => {
    expect(sectorGap({ ...UNIT, usable_area_ha: 0 }, undefined, SEASON)).toBe('water')
    expect(sectorGap(UNIT, undefined, SEASON)).toBe('herd')
    expect(sectorGap(UNIT, HERD, { ...SEASON, rainfall_mm: null })).toBe('rainfall')
    expect(sectorGap(UNIT, HERD, SEASON)).toBeNull()
  })
})

describe('loadSummary', () => {
  it('dice cuánto se pasa, cuánto falta o que está dentro', () => {
    expect(loadSummary(result('above', 76.1, 68.6))).toBe('Hay 7,5 EV más de lo que soporta')
    expect(loadSummary(result('below', 40, 68.6))).toBe('Entran 28,6 EV más')
    expect(loadSummary(result('within', 60, 68.6))).toBe('Dentro de lo que soporta')
  })

  it('calcula la parte del rodeo máximo que ocupa el rodeo actual', () => {
    expect(loadPercent(result('above', 76.1, 68.6))).toBe(111)
  })
})

describe('currentStep', () => {
  const scenario = { id: 7, name: 'La Aguada', is_main: true }

  it('avanza a medida que se cargan el escenario, los sectores, las aguadas y el rodeo', () => {
    expect(currentStep(undefined, [], [], undefined)).toBe(1)
    expect(currentStep(scenario, [], [], SEASON)).toBe(2)
    expect(currentStep(scenario, [{ ...UNIT, usable_area_ha: 0 }], [], SEASON)).toBe(3)
    expect(currentStep(scenario, [UNIT], [], SEASON)).toBe(4)
    expect(currentStep(scenario, [UNIT], [HERD], { ...SEASON, rainfall_mm: null })).toBe(4)
    expect(currentStep(scenario, [UNIT], [HERD], SEASON)).toBe(5)
  })
})
