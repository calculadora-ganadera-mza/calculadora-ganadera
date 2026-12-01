<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { RouterLink, type RouteLocationRaw } from 'vue-router'
import { calculateCarryingCapacity, type CarryingCapacityResult } from '@/api/carryingCapacity'
import { listHerds, type Herd } from '@/api/herds'
import { listProductionUnits, type ProductionUnit } from '@/api/productionUnits'
import { listScenarios, listSeasons, type Scenario, type Season } from '@/api/scenarios'
import PageHeader from '@/components/PageHeader.vue'
import { hectares } from '@/utils/farm'
import { integer, oneDecimal, upToOneDecimal } from '@/utils/format'
import {
  currentStep,
  GAP_LABELS,
  LOAD_LABELS,
  loadPercent,
  loadSummary,
  sectorGap,
  type SectorGap,
} from '@/utils/home'
import { seasonName } from '@/utils/season'

// Inicio: la carga de cada sector del escenario principal en la campaña actual.
// Quien recién empieza ve los pasos para llegar al primer cálculo.
const scenario = ref<Scenario>()
const season = ref<Season>()
const units = ref<ProductionUnit[]>([])
const herds = ref<Herd[]>([])
// Resultado de cada sector que tiene todos los datos, por id del sector
const results = ref(new Map<number, CarryingCapacityResult>())
const loading = ref(true)
const error = ref('')

interface SectorRow {
  unit: ProductionUnit
  gap: SectorGap | null
  result?: CarryingCapacityResult
  // Adónde lleva tocar el sector: al resultado o a cargar lo que falta
  to: RouteLocationRaw
}

const rows = computed<SectorRow[]>(() => {
  const scenarioId = scenario.value?.id
  const current = season.value
  if (!scenarioId || !current) return []
  return units.value.map((unit) => {
    const herd = herds.value.find((item) => item.production_unit_id === unit.id)
    const gap = sectorGap(unit, herd, current)
    const sector = { scenarioId, unitId: unit.id }
    const to: RouteLocationRaw =
      gap === 'water'
        ? { name: 'new-water-point', params: sector, query: { season: current.id } }
        : gap === 'rainfall'
          ? { name: 'scenario', params: { scenarioId }, query: { season: current.id } }
          : gap === 'herd'
            ? { name: 'sector', params: sector, query: { season: current.id } }
            : {
                name: 'carrying-capacity-result',
                params: { ...sector, seasonId: current.id },
              }
    return { unit, gap, result: results.value.get(unit.id), to }
  })
})

const step = computed(() => currentStep(scenario.value, units.value, herds.value, season.value))
// Los pasos se muestran hasta que haya al menos un sector dibujado
const showSteps = computed(() => !loading.value && step.value <= 2)

const totalArea = computed(() => units.value.reduce((sum, unit) => sum + unit.area_ha, 0))

const subtitle = computed(() =>
  scenario.value && season.value
    ? `${scenario.value.name}, campaña ${seasonName(season.value.start_date, season.value.end_date)}`
    : undefined,
)

const STEPS = [
  { title: 'Crear el escenario', hint: 'El campo y la primera campaña.' },
  { title: 'Dibujar los sectores', hint: 'Cada potrero en el mapa.' },
  { title: 'Ubicar las aguadas', hint: 'Y cuántos litros reponen por día.' },
  { title: 'Cargar el rodeo y la lluvia', hint: 'Animales y lluvia.' },
  { title: 'Calcular la receptividad', hint: 'Y ver la carga del sector.' },
]

// Adónde lleva el botón del paso en curso
const stepLink = computed<RouteLocationRaw>(() =>
  scenario.value
    ? { name: 'new-sector', params: { scenarioId: scenario.value.id } }
    : { name: 'scenarios' },
)

async function load() {
  loading.value = true
  error.value = ''
  try {
    const scenarios = await listScenarios()
    scenario.value = scenarios.find((item) => item.is_main) ?? scenarios[0]
    if (!scenario.value) return
    const [seasons, loadedUnits] = await Promise.all([
      listSeasons(scenario.value.id),
      listProductionUnits(scenario.value.id),
    ])
    season.value = seasons.find((item) => item.is_current) ?? seasons[seasons.length - 1]
    units.value = loadedUnits
    herds.value = season.value ? await listHerds(season.value.id) : []
    await calculateAll()
  } catch {
    error.value = 'No se pudo cargar el inicio. Volver a intentar.'
  } finally {
    loading.value = false
  }
}

// Calcula la carga de los sectores que tienen todos los datos. Si uno falla,
// ese sector queda sin resultado y los demás se muestran igual.
async function calculateAll() {
  const current = season.value
  if (!current?.rainfall_mm) return
  const rainfall = current.rainfall_mm
  const loaded = new Map<number, CarryingCapacityResult>()
  await Promise.all(
    units.value.map(async (unit) => {
      const herd = herds.value.find((item) => item.production_unit_id === unit.id)
      if (!herd || sectorGap(unit, herd, current)) return
      try {
        loaded.set(
          unit.id,
          await calculateCarryingCapacity(unit.id, { ...herd, rainfall_mm: rainfall }),
        )
      } catch {
        // Sin resultado: la fila lleva igual a la pantalla del cálculo
      }
    }),
  )
  results.value = loaded
}

onMounted(load)
</script>

<template>
  <div class="page">
    <PageHeader title="Inicio" :subtitle="subtitle" />

    <p v-if="loading" class="hint" role="status">Cargando…</p>
    <div v-else-if="error" class="panel" role="alert">
      <p class="error">{{ error }}</p>
      <button type="button" class="btn" @click="load">Reintentar</button>
    </div>

    <section v-else-if="showSteps" class="panel" aria-labelledby="steps-heading">
      <h2 id="steps-heading">Para empezar</h2>
      <ol class="steps">
        <li
          v-for="(item, index) in STEPS"
          :key="item.title"
          class="step"
          :class="{ current: index + 1 === step, done: index + 1 < step }"
          :aria-current="index + 1 === step ? 'step' : undefined"
        >
          <span class="step-number" aria-hidden="true">{{ index + 1 }}</span>
          <div class="step-text">
            <strong>{{ item.title }}</strong>
            <p class="hint">{{ item.hint }}</p>
          </div>
          <RouterLink v-if="index + 1 === step" :to="stepLink" class="btn btn-primary">
            {{ step === 1 ? 'Crear escenario' : 'Dibujar sector' }}
          </RouterLink>
        </li>
      </ol>
    </section>

    <div v-else class="home-grid">
      <section class="panel load-panel" aria-labelledby="load-heading">
        <h2 id="load-heading">Carga de cada sector</h2>
        <table class="load-table">
          <thead>
            <tr>
              <th scope="col">Sector</th>
              <th scope="col" class="number">Rodeo actual</th>
              <th scope="col" class="number">Rodeo máximo</th>
              <th scope="col">Carga</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="row in rows" :key="row.unit.id">
              <td class="name">
                <RouterLink :to="row.to" class="row-link">{{ row.unit.name }}</RouterLink>
                <span class="hint mobile-hint">
                  {{
                    row.result
                      ? loadSummary(row.result)
                      : row.gap
                        ? GAP_LABELS[row.gap].missing
                        : 'Ver el cálculo'
                  }}
                </span>
              </td>
              <td class="number desktop-cell">
                {{
                  row.result
                    ? `${oneDecimal.format(row.result.load_thermometer.current_cow_equivalents)} EV`
                    : '—'
                }}
              </td>
              <td class="number desktop-cell">
                {{
                  row.result ? `${oneDecimal.format(row.result.max_herd.cow_equivalents)} EV` : '—'
                }}
              </td>
              <td class="load-cell">
                <template v-if="row.result">
                  <span class="bar desktop-cell" aria-hidden="true">
                    <span
                      class="fill"
                      :class="row.result.load_thermometer.status"
                      :style="{ width: `${Math.min(loadPercent(row.result), 100)}%` }"
                    />
                  </span>
                  <span class="tag" :class="row.result.load_thermometer.status">
                    {{ LOAD_LABELS[row.result.load_thermometer.status] }}
                    <span class="desktop-inline">, {{ loadPercent(row.result) }} %</span>
                  </span>
                </template>
                <span v-else-if="row.gap" class="gap desktop-cell">
                  <span class="hint">{{ GAP_LABELS[row.gap].missing }}</span>
                  <RouterLink :to="row.to">{{ GAP_LABELS[row.gap].action }}</RouterLink>
                </span>
                <svg class="chevron" viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
                  <path
                    d="M9 6l6 6-6 6"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                  />
                </svg>
              </td>
            </tr>
          </tbody>
        </table>
      </section>

      <section class="panel farm-data" aria-label="Datos del campo">
        <dl>
          <div>
            <dt class="hint">Lluvia de la campaña anterior</dt>
            <dd>
              <template v-if="season?.rainfall_mm">
                {{ upToOneDecimal.format(season.rainfall_mm) }} <span class="unit">mm</span>
              </template>
              <RouterLink
                v-else-if="scenario && season"
                :to="{
                  name: 'scenario',
                  params: { scenarioId: scenario.id },
                  query: { season: season.id },
                }"
                class="load-link"
                >Cargar lluvia</RouterLink
              >
            </dd>
          </div>
          <div>
            <dt class="hint">Superficie total</dt>
            <dd>{{ hectares(totalArea) }} <span class="unit">ha</span></dd>
          </div>
          <div class="desktop-block">
            <dt class="hint">Sectores</dt>
            <dd>{{ integer.format(units.length) }}</dd>
          </div>
        </dl>
      </section>
    </div>
  </div>
</template>

<style scoped>
/* La tabla y los datos del campo, uno debajo del otro; en pantallas anchas,
   los datos al costado */
.home-grid {
  display: grid;
  gap: 16px;
  align-items: start;
}

@media (min-width: 1100px) {
  .home-grid {
    grid-template-columns: minmax(0, 1fr) 280px;
  }
}

/* Pasos para empezar */
.steps {
  display: grid;
  margin: 12px 0 0;
  padding: 0;
  list-style: none;
}

.step {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px 14px;
  min-height: 56px;
  padding: 12px 0;
  border-top: 1px solid var(--color-border);
}

.step .hint {
  display: none;
}

.step.current .hint {
  display: block;
}

.step-number {
  flex: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 34px;
  height: 34px;
  border: 1.5px solid var(--color-field-border);
  border-radius: 50%;
  background: var(--color-surface);
  color: var(--color-text-muted);
  font-weight: 700;
}

.step.current .step-number {
  border-color: var(--color-brand);
  background: var(--color-brand);
  color: var(--color-on-brand);
}

.step.done .step-number {
  border-color: var(--color-success);
  color: var(--color-success);
}

.step-text {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
  font-size: 1.05rem;
}

.step .btn {
  width: 100%;
}

/* Carga de cada sector: en el celular, una fila por sector que se toca entera */
.load-panel {
  padding: 0;
  overflow: hidden;
}

.load-panel h2 {
  padding: 18px 20px 12px;
}

.load-table {
  width: 100%;
  border-collapse: collapse;
}

.load-table thead,
.desktop-cell,
.desktop-inline,
.farm-data dl > .desktop-block {
  display: none;
}

.load-table tr {
  position: relative;
  display: flex;
  align-items: center;
  gap: 12px;
  min-height: 76px;
  padding: 14px 20px;
  border-top: 1px solid var(--color-border);
}

.load-table tr:hover {
  background: var(--color-hover);
}

.load-table td {
  padding: 0;
}

.name {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.row-link {
  color: var(--color-text);
  font-size: 1.1rem;
  font-weight: 700;
  text-decoration: none;
}

/* Toda la fila responde al toque */
.row-link::after {
  content: '';
  position: absolute;
  inset: 0;
}

.load-cell {
  display: flex;
  align-items: center;
  gap: 12px;
}

.chevron {
  flex: none;
  color: var(--color-text-muted);
}

.tag .desktop-inline {
  margin-left: -6px;
}

.tag.above {
  background: var(--color-warning-soft);
  color: var(--color-warning);
}

/* Datos del campo */
.farm-data dl {
  display: grid;
  margin: 0;
}

.farm-data dl > div {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  gap: 12px;
  min-height: 52px;
  padding: 10px 0;
  border-top: 1px solid var(--color-border);
}

.farm-data dl > div:first-child {
  border-top: 0;
}

.farm-data dd {
  margin: 0;
  font-size: 1.2rem;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}

.load-link {
  position: relative;
  font-size: 1rem;
}

/* Computadora: tabla completa y los datos del campo al costado */
@media (min-width: 768px) {
  .home-grid {
    gap: 24px;
    align-items: start;
  }

  .steps {
    grid-template-columns: repeat(auto-fit, minmax(170px, 1fr));
    gap: 12px;
  }

  .step {
    flex-direction: column;
    align-items: flex-start;
    padding: 16px;
    border: 1px solid var(--color-border);
    border-radius: 14px;
  }

  .step .hint {
    display: block;
  }

  .load-panel {
    padding: 24px;
  }

  .load-panel h2 {
    padding: 0 0 12px;
  }

  .load-table thead {
    display: table-header-group;
  }

  .load-table tr {
    display: table-row;
    min-height: 0;
    padding: 0;
  }

  .load-table tr:hover {
    background: none;
  }

  .load-table th,
  .load-table td {
    height: 58px;
    padding: 10px;
    border-bottom: 1px solid var(--color-border);
    text-align: left;
    vertical-align: middle;
  }

  .load-table th {
    height: auto;
    border-bottom-width: 1.5px;
    border-bottom-color: var(--color-border-strong);
    color: var(--color-text-muted);
    font-size: 0.95rem;
    font-weight: 600;
  }

  .load-table .number {
    text-align: right;
    font-variant-numeric: tabular-nums;
  }

  .desktop-cell {
    display: table-cell;
  }

  .desktop-inline {
    display: inline;
  }

  .farm-data dl > .desktop-block {
    display: flex;
  }

  .mobile-hint,
  .chevron {
    display: none;
  }

  .name {
    display: table-cell;
  }

  .row-link {
    font-size: 1rem;
    text-decoration: underline;
  }

  .row-link::after {
    display: none;
  }

  .load-cell {
    display: table-cell;
  }

  .load-cell > * + * {
    margin-left: 12px;
  }

  .bar {
    display: inline-block;
    width: 120px;
    height: 12px;
    border-radius: 6px;
    background: var(--color-hover);
    overflow: hidden;
    vertical-align: middle;
  }

  .fill {
    display: block;
    height: 100%;
    background: var(--color-text-muted);
  }

  .fill.above {
    background: var(--color-warning);
  }

  .gap {
    display: inline-flex;
    flex-wrap: wrap;
    gap: 4px 12px;
  }

  .gap a {
    font-weight: 600;
  }

  .farm-data dl > div {
    flex-direction: column;
    align-items: flex-start;
    gap: 2px;
  }

  .farm-data dd {
    font-size: 1.6rem;
  }
}
</style>
