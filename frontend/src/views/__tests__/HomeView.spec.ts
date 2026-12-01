import { beforeEach, describe, expect, it, vi } from 'vitest'
import { calculateCarryingCapacity, type CarryingCapacityResult } from '@/api/carryingCapacity'
import { listHerds, type Herd } from '@/api/herds'
import { listProductionUnits } from '@/api/productionUnits'
import { listScenarios, listSeasons } from '@/api/scenarios'
import { NORTH, SCENARIO, SOUTH, openAt, season } from './farmFixtures'

vi.mock('@/api/scenarios', () => ({ listScenarios: vi.fn(), listSeasons: vi.fn() }))
vi.mock('@/api/productionUnits', async (original) => ({
  ...(await original<typeof import('@/api/productionUnits')>()),
  listProductionUnits: vi.fn(),
}))
vi.mock('@/api/herds', () => ({ listHerds: vi.fn() }))
vi.mock('@/api/carryingCapacity', () => ({ calculateCarryingCapacity: vi.fn() }))

const HERD = { id: 3, season_id: 12, production_unit_id: 1, categories: [] } as unknown as Herd
const RESULT = {
  load_thermometer: { status: 'above', current_cow_equivalents: 76.1, below_cow_equivalents: 50 },
  max_herd: { cow_equivalents: 68.6, limited_by: 'pasture' },
} as CarryingCapacityResult

beforeEach(() => {
  vi.resetAllMocks()
  vi.mocked(listScenarios).mockResolvedValue([SCENARIO])
  vi.mocked(listSeasons).mockResolvedValue([{ ...season(12, 2026, true), rainfall_mm: 312 }])
  vi.mocked(listProductionUnits).mockResolvedValue([NORTH, { ...SOUTH, usable_area_ha: 0 }])
  vi.mocked(listHerds).mockResolvedValue([HERD])
  vi.mocked(calculateCarryingCapacity).mockResolvedValue(RESULT)
})

describe('Inicio', () => {
  it('muestra la carga de cada sector del escenario principal y qué le falta a cada uno', async () => {
    const { wrapper } = await openAt('/')

    expect(wrapper.findAll('.subtitle span').map((span) => span.text())).toEqual([
      'La Aguada',
      'Campaña 2026/27',
    ])
    expect(calculateCarryingCapacity).toHaveBeenCalledTimes(1)
    expect(calculateCarryingCapacity).toHaveBeenCalledWith(1, { ...HERD, rainfall_mm: 312 })
    const rows = wrapper.findAll('tbody tr')
    expect(rows[0]!.text()).toContain('Hay 7,5 EV más de lo que soporta')
    expect(rows[0]!.text()).toContain('Por encima')
    expect(rows[0]!.get('.row-link').attributes('href')).toBe(
      '/calculators/carrying-capacity/7/1/12',
    )
    expect(rows[1]!.text()).toContain('Faltan las aguadas')
    expect(rows[1]!.get('.row-link').attributes('href')).toBe(
      '/farm/7/sectors/2/water-points/new?season=12',
    )
    expect(wrapper.get('.farm-data').text()).toContain('312 mm')
    expect(wrapper.get('.farm-data').text()).toContain('150 ha')
  })

  it('a quien recién empieza le muestra los pasos, con el primero a mano', async () => {
    vi.mocked(listScenarios).mockResolvedValue([])
    const { wrapper } = await openAt('/')

    const current = wrapper.get('[aria-current="step"]')
    expect(current.text()).toContain('Crear el escenario')
    expect(current.get('a').attributes('href')).toBe('/farm/scenarios')
    expect(wrapper.findAll('.steps li')).toHaveLength(5)
  })

  it('con el escenario sin sectores, el paso siguiente es dibujar uno', async () => {
    vi.mocked(listProductionUnits).mockResolvedValue([])
    const { wrapper } = await openAt('/')

    const current = wrapper.get('[aria-current="step"]')
    expect(current.text()).toContain('Dibujar los sectores')
    expect(current.get('a').attributes('href')).toBe('/farm/7/sectors/new')
  })
})
