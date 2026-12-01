import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createMemoryHistory, createRouter, RouterView } from 'vue-router'
import { createPinia } from 'pinia'
import CarryingCapacityView from '../CarryingCapacityView.vue'
import CarryingCapacityResultView from '../CarryingCapacityResultView.vue'
import { listAnimalCategories, listHerds } from '@/api/herds'
import { listProductionUnits } from '@/api/productionUnits'
import { listScenarios, listSeasons } from '@/api/scenarios'

vi.mock('@/api/scenarios', () => ({ listScenarios: vi.fn(), listSeasons: vi.fn() }))
vi.mock('@/api/productionUnits', () => ({ listProductionUnits: vi.fn() }))
vi.mock('@/api/herds', () => ({ listAnimalCategories: vi.fn(), listHerds: vi.fn() }))

const season = {
  id: 12,
  start_year: 2026,
  start_date: '2026-07-01',
  end_date: '2027-06-30',
  rainfall_mm: 300,
  is_current: true,
}
const unit = {
  id: 2,
  name: 'Sector 1',
  area_ha: 100,
  usable_area_ha: 60,
  refill_l_day: null,
  polygon: { type: 'Polygon' as const, coordinates: [] },
}

const COW = {
  id: 1,
  code: 'cow',
  name: 'Vaca',
  cow_equivalent: 1,
  summer_water_l_day: 60,
  winter_water_l_day: 40,
}
const HERD = {
  id: 35,
  season_id: 12,
  production_unit_id: 2,
  categories: [{ animal_category_id: 1, quantity: 20 }],
  range_condition: 'good' as const,
  replacement_rate: 0.2,
  weaning_rate: 0.65,
  early_weaning: false,
  supplemented: false,
  breeding_start: '2026-11-01',
  breeding_end: '2027-01-31',
}

beforeEach(() => {
  vi.resetAllMocks()
  vi.mocked(listHerds).mockResolvedValue([])
  vi.mocked(listScenarios).mockResolvedValue([
    { id: 7, name: 'La Esperanza', is_main: true },
    { id: 8, name: 'El Molle', is_main: false },
  ])
  vi.mocked(listSeasons).mockResolvedValue([
    { ...season, id: 11, start_date: '2025-07-01', end_date: '2026-06-30', is_current: false },
    season,
  ])
  vi.mocked(listProductionUnits).mockResolvedValue([unit, { ...unit, id: 3, name: 'Sector 2' }])
  vi.mocked(listAnimalCategories).mockResolvedValue([COW])
})
afterEach(() => vi.unstubAllGlobals())

const EmptyView = { render: () => null }

async function open(path: string) {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/calc', name: 'carrying-capacity', component: CarryingCapacityView },
      {
        path: '/calc/:scenarioId/:unitId/:seasonId',
        name: 'carrying-capacity-result',
        component: CarryingCapacityResultView,
      },
      { path: '/farm/:scenarioId', name: 'scenario', component: EmptyView },
      { path: '/farm/:scenarioId/sectors/:unitId', name: 'sector', component: EmptyView },
      { path: '/:other(.*)', component: EmptyView },
    ],
  })
  await router.push(path)
  const wrapper = mount(RouterView, { global: { plugins: [router, createPinia()] } })
  await flushPromises()
  return { router, wrapper }
}

// Dato, valor y enlace de cada fila de los datos del cálculo
function dataRows(wrapper: Awaited<ReturnType<typeof open>>['wrapper']) {
  return wrapper.findAll('.calculation-data .data-list > div').map((row) => ({
    label: row.get('dt').text(),
    value: row.get('dd').text(),
    link: row.find('a').exists() ? row.get('a').attributes('href') : undefined,
  }))
}

describe('Elegir qué calcular', () => {
  it('arranca con el escenario principal y la campaña actual, y pide el sector', async () => {
    const { wrapper } = await open('/calc')
    const [scenario, unitSelect, seasonSelect] = wrapper.findAll('select')

    expect(listSeasons).toHaveBeenCalledWith(7)
    expect((scenario!.element as HTMLSelectElement).value).toBe('7')
    expect((unitSelect!.element as HTMLSelectElement).value).toBe('')
    expect((seasonSelect!.element as HTMLSelectElement).value).toBe('12')
    expect(wrapper.find('button').attributes('disabled')).toBeDefined()
  })

  it('llega con todo elegido desde el sector y abre el resultado', async () => {
    vi.mocked(listHerds).mockResolvedValue([{ ...HERD, season_id: 11, production_unit_id: 3 }])
    const { router, wrapper } = await open('/calc?scenario=8&unit=3&season=11')

    expect(listSeasons).toHaveBeenCalledWith(8)
    expect(listHerds).toHaveBeenCalledWith(11)
    expect(wrapper.get('button[type="submit"]').attributes('disabled')).toBeUndefined()
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(router.currentRoute.value.path).toBe('/calc/8/3/11')
  })

  it('al cambiar de escenario vuelve a pedir el sector', async () => {
    const { wrapper } = await open('/calc?scenario=7&unit=2&season=12')

    await wrapper.findAll('select')[0]!.setValue(8)
    await flushPromises()

    expect(listProductionUnits).toHaveBeenLastCalledWith(8)
    expect((wrapper.findAll('select')[1]!.element as HTMLSelectElement).value).toBe('')
    expect(wrapper.find('button').attributes('disabled')).toBeDefined()
  })

  it('muestra los datos que va a usar el cálculo', async () => {
    vi.mocked(listHerds).mockResolvedValue([HERD])
    vi.mocked(listProductionUnits).mockResolvedValue([{ ...unit, refill_l_day: 4200 }])
    const { wrapper } = await open('/calc?scenario=7&unit=2&season=12')

    expect(dataRows(wrapper)).toEqual([
      { label: 'Lluvia de la campaña anterior', value: '300 mm', link: undefined },
      { label: 'Superficie aprovechable', value: '60,0 ha', link: undefined },
      { label: 'Reposición de las aguadas', value: '4.200 L/día', link: undefined },
      { label: 'Rodeo cargado', value: 'Vaca 20', link: undefined },
      { label: 'Estado del campo', value: 'Bueno', link: undefined },
    ])
    expect(wrapper.get('button[type="submit"]').attributes('disabled')).toBeUndefined()
  })

  it('marca lo que falta antes de calcular y enlaza a donde se carga', async () => {
    vi.mocked(listSeasons).mockResolvedValue([{ ...season, rainfall_mm: null }])
    const { wrapper } = await open('/calc?scenario=7&unit=2&season=12')

    const sector = '/farm/7/sectors/2?season=12'
    expect(dataRows(wrapper)).toEqual([
      {
        label: 'Lluvia de la campaña anterior',
        value: 'Falta',
        link: '/farm/7?season=12&calculate=2',
      },
      { label: 'Superficie aprovechable', value: '60,0 ha', link: undefined },
      { label: 'Reposición de las aguadas', value: 'Falta', link: sector },
      { label: 'Rodeo cargado', value: 'Falta', link: sector },
      { label: 'Estado del campo', value: 'Falta', link: sector },
    ])
    expect(wrapper.get('.calculation-data a').text()).toBe('Cargar la lluvia')
    expect(wrapper.get('button[type="submit"]').attributes('disabled')).toBeDefined()
  })

  it('al volver de guardar la lluvia avisa que ya se puede calcular', async () => {
    vi.mocked(listHerds).mockResolvedValue([HERD])
    const { wrapper } = await open('/calc?scenario=7&unit=2&season=12&rainfall=saved')

    expect(wrapper.get('[role="status"]').text()).toBe('Lluvia guardada. Ya se puede calcular.')
    expect(wrapper.get('button[type="submit"]').attributes('disabled')).toBeUndefined()

    // El aviso es de esa elección: al elegir otro sector desaparece
    await wrapper.findAll('select')[1]!.setValue(3)
    expect(wrapper.find('[role="status"]').exists()).toBe(false)
  })

  it('borra el error de los rodeos al elegir otra campaña que sí carga', async () => {
    vi.mocked(listHerds).mockRejectedValueOnce(new Error('sin conexión'))
    const { wrapper } = await open('/calc?scenario=7&unit=2&season=12')
    expect(wrapper.get('[role="alert"]').text()).toBe(
      'No se pudieron cargar los datos de la campaña.',
    )

    await wrapper.findAll('select')[2]!.setValue(11)
    await flushPromises()

    expect(wrapper.find('[role="alert"]').exists()).toBe(false)
  })

  it('simula en la pantalla del resultado y permite volver al cálculo de la campaña', async () => {
    vi.mocked(listAnimalCategories).mockResolvedValue([
      {
        id: 1,
        code: 'cow',
        name: 'Vaca',
        cow_equivalent: 1,
        summer_water_l_day: 60,
        winter_water_l_day: 40,
      },
    ])
    vi.mocked(listHerds).mockResolvedValue([
      {
        id: 35,
        season_id: 11,
        production_unit_id: 2,
        categories: [{ animal_category_id: 1, quantity: 20 }],
        range_condition: 'good',
        replacement_rate: 0.2,
        weaning_rate: 0.65432,
        early_weaning: false,
        supplemented: false,
        breeding_start: '2025-11-01',
        breeding_end: '2026-01-31',
      },
    ])
    const resultResponse = (capacity: number, simulated = false) =>
      new Response(
        JSON.stringify({
          area_ha: 100,
          carrying_capacity_ha_per_cow_equivalent: capacity,
          usable_area_ha: 60,
          pasture_breakdown: {
            cow_equivalent_dm_intake_kg_year: 3285,
            consumable_forage_kg_ha_year: 217.8,
            base_carrying_capacity_ha_per_cow_equivalent: capacity,
            indices: [],
          },
          pasture_limit_cow_equivalents: simulated ? 26 : 20,
          water: {
            evaluated: false,
            limit_cow_equivalents: null,
            refill_l_day: null,
            summer_need_l_day: simulated ? 1800 : 1400,
            winter_need_l_day: simulated ? 950 : 750,
          },
          max_herd: {
            cow_equivalents: simulated ? 26 : 20,
            limited_by: 'pasture',
          },
          max_breeding_herd: null,
          scaled_herd: null,
          load_thermometer: {
            status: simulated ? 'within' : 'above',
            current_cow_equivalents: simulated ? 25.5 : 21,
            below_cow_equivalents: simulated ? 23.4 : 18,
          },
          warnings: [],
        }),
      )
    let resolveCalculation!: (response: Response) => void
    const calculation = new Promise<Response>((resolve) => {
      resolveCalculation = resolve
    })
    const fetchMock = vi
      .fn()
      .mockReturnValueOnce(calculation)
      .mockImplementation(() => resultResponse(12.9, true))
    vi.stubGlobal('fetch', fetchMock)
    const { router, wrapper } = await open('/calc?scenario=7&unit=2&season=11')
    expect(wrapper.find('.simulate-button').exists()).toBe(false)
    await wrapper.get('form').trigger('submit')
    await flushPromises()

    expect(router.currentRoute.value.path).toBe('/calc/7/2/11')
    expect(fetchMock.mock.calls[0]?.[0]).toMatch(/\/production-units\/2\/carrying-capacity$/)
    expect(wrapper.find('.simulate-button').exists()).toBe(false)
    resolveCalculation(resultResponse(15.1))
    await flushPromises()

    // Un solo botón: en el celular dice «Simular» y en la computadora el texto completo
    const simulateButton = wrapper.get('.simulate-button')
    expect(simulateButton.get('.desktop-only').text()).toBe('Simular otros valores')
    await simulateButton.trigger('click')
    await flushPromises()

    expect(router.currentRoute.value.path).toBe('/calc/7/2/11')
    expect(wrapper.get('.simulation-notice').text()).toContain('Modo simulación')
    expect(wrapper.get('#simulation-title').text()).toBe('Valores simulados')
    expect(wrapper.get('button[type="submit"]').text()).toBe('Recalcular')
    expect(wrapper.findAll('form select')).toHaveLength(1)
    expect(listHerds).toHaveBeenCalledWith(11)
    // Una vez para elegir y otra en el resultado: simular no vuelve a pedirlos
    expect(listHerds).toHaveBeenCalledTimes(2)
    expect(wrapper.get<HTMLInputElement>('#qty-simulation-1').element.value).toBe('20')
    expect(wrapper.get<HTMLInputElement>('#replacement-simulation').element.value).toBe('20')

    const [rainfall, bulls] = wrapper.findAll<HTMLInputElement>('.simulation-inputs input')
    expect(rainfall?.element.value).toBe('300')
    for (const invalidRainfall of ['', 0, -1]) {
      await rainfall!.setValue(invalidRainfall)
      await wrapper.get('form').trigger('submit')
      expect(wrapper.get('[role="alert"]').text()).toContain(
        'La lluvia tiene que ser mayor que cero.',
      )
    }
    expect(fetchMock).toHaveBeenCalledTimes(1)

    await rainfall!.setValue(350.5)
    await bulls!.setValue(4)
    await wrapper.get('#replacement-simulation').setValue(25)
    await wrapper.get('#qty-simulation-1').setValue(24)
    await wrapper.get('form').trigger('submit')
    await flushPromises()

    expect(fetchMock).toHaveBeenCalledTimes(2)
    const [url, init] = fetchMock.mock.calls[1]!
    expect(url).toMatch(/\/production-units\/2\/carrying-capacity$/)
    expect(init.method).toBe('POST')
    expect(JSON.parse(init.body)).toEqual({
      categories: [{ animal_category_id: 1, quantity: 24 }],
      range_condition: 'good',
      replacement_rate: 0.25,
      weaning_rate: 0.65432,
      early_weaning: false,
      supplemented: false,
      breeding_start: '2025-11-01',
      breeding_end: '2026-01-31',
      rainfall_mm: 350.5,
      bulls_per_100_cows: 4,
    })
    expect(wrapper.findAll('.kpis')).toHaveLength(1)
    expect(wrapper.get('.indicators .kpi .value').text()).toBe('12,9 ha/EV')
    expect(wrapper.get('.indicators .kpi .sub').text()).toContain('350,5 mm de lluvia')
    expect(wrapper.get('.load .status').text()).toBe('Dentro')
    expect(wrapper.get('.water-need').text()).toContain('1.800')
    // Los datos usados muestran lo simulado, sin enlaces para cambiarlo
    const used = wrapper.get('.details .data-list').text()
    expect(used).toContain('350,5 mm')
    expect(used).toContain('Toros cada 100 vacas4')
    expect(wrapper.findAll('.details .data-list a')).toHaveLength(0)

    const restoreButton = wrapper.get('.simulation-notice button')
    expect(restoreButton.text()).toBe('Volver a mis datos')
    await restoreButton.trigger('click')

    expect(wrapper.find('.simulation-notice').exists()).toBe(false)
    expect(wrapper.find('form').exists()).toBe(false)
    expect(wrapper.get('.indicators .kpi .value').text()).toBe('15,1 ha/EV')
    expect(wrapper.get('.indicators .kpi .sub').text()).toContain('300 mm de lluvia')
    expect(wrapper.get('.load .status').text()).toBe('Por encima')
    expect(wrapper.get('.water-need').text()).toContain('1.400')
    expect(fetchMock).toHaveBeenCalledTimes(2)

    await wrapper.get('.simulate-button').trigger('click')
    await flushPromises()
    expect(wrapper.get<HTMLInputElement>('#qty-simulation-1').element.value).toBe('20')
    expect(wrapper.get<HTMLInputElement>('.simulation-inputs input').element.value).toBe('300')
  })
})
