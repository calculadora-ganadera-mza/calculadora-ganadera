<script setup lang="ts">
import PageHeader from '@/components/PageHeader.vue'
import { computed, onMounted, ref, watch } from 'vue'
import { RouterLink, useRoute, useRouter, type RouteLocationRaw } from 'vue-router'
import { listAnimalCategories, listHerds, type AnimalCategory, type Herd } from '@/api/herds'
import { listProductionUnits, type ProductionUnit } from '@/api/productionUnits'
import { listScenarios, listSeasons, type Scenario, type Season } from '@/api/scenarios'
import { loadedAnimals, RANGE_CONDITION_LABELS } from '@/utils/herd'
import { pickSeason, seasonName } from '@/utils/season'
import { integer, oneDecimal, upToOneDecimal } from '@/utils/format'

const route = useRoute()
const router = useRouter()
const scenarios = ref<Scenario[]>([])
const seasons = ref<Season[]>([])
const units = ref<ProductionUnit[]>([])
const scenarioId = ref<number>()
const unitId = ref<number>()
const seasonId = ref<number>()
const categories = ref<AnimalCategory[]>([])
// Rodeos de la campaña elegida; undefined mientras se cargan
const herds = ref<Herd[]>()
const loading = ref(true)
const error = ref('')

const unit = computed(() => units.value.find((item) => item.id === unitId.value))
const season = computed(() => seasons.value.find((item) => item.id === seasonId.value))
const herd = computed(() => herds.value?.find((item) => item.production_unit_id === unitId.value))

// Datos que va a usar el cálculo. Si falta uno, la fila lo marca y enlaza a
// donde se carga. La lluvia, el rodeo y la superficie hacen falta para calcular.
const calculationData = computed(() => {
  if (!scenarioId.value || !unit.value || !season.value || !herds.value) return undefined
  const sector: RouteLocationRaw = {
    name: 'sector',
    params: { scenarioId: scenarioId.value, unitId: unit.value.id },
    query: { season: season.value.id },
  }
  const rainfall = season.value.rainfall_mm
  const refill = unit.value.refill_l_day
  const animals = herd.value ? loadedAnimals(herd.value, categories.value) : []
  return [
    {
      label: 'Lluvia de la campaña anterior',
      value: rainfall ? `${upToOneDecimal.format(rainfall)} mm` : undefined,
      required: true,
      load: 'la lluvia',
      to: {
        name: 'scenario',
        params: { scenarioId: scenarioId.value },
        query: { season: season.value.id, calculate: unit.value.id },
      },
    },
    {
      label: 'Superficie aprovechable',
      value:
        unit.value.usable_area_ha > 0
          ? `${oneDecimal.format(unit.value.usable_area_ha)} ha`
          : undefined,
      required: true,
      load: 'una aguada en el sector',
      to: sector,
    },
    {
      label: 'Reposición de las aguadas',
      value: refill === null ? undefined : `${integer.format(refill)} L/día`,
      required: false,
      load: 'los litros de las aguadas',
      to: sector,
    },
    {
      label: 'Rodeo cargado',
      value: herd.value ? 'Sin animales' : undefined,
      animals,
      required: true,
      load: 'el rodeo',
      to: sector,
    },
    {
      label: 'Estado del campo',
      value: herd.value ? RANGE_CONDITION_LABELS[herd.value.range_condition] : undefined,
      required: true,
      load: 'el estado del campo',
      to: sector,
    },
  ]
})

const ready = computed(
  () =>
    !loading.value &&
    !!calculationData.value?.every((row) => !row.required || row.value !== undefined),
)

// Se vuelve de cargar la lluvia para esta misma elección (?rainfall=saved)
const rainfallSaved = computed(
  () =>
    route.query.rainfall === 'saved' &&
    scenarioId.value === queryId('scenario') &&
    unitId.value === queryId('unit') &&
    seasonId.value === queryId('season') &&
    !!season.value?.rainfall_mm,
)

// Rodeos de la campaña elegida, para saber si el sector tiene datos
watch(seasonId, async (id) => {
  herds.value = undefined
  error.value = ''
  if (!id) return
  try {
    const loaded = await listHerds(id)
    if (seasonId.value === id) herds.value = loaded
  } catch {
    error.value = 'No se pudieron cargar los datos de la campaña.'
  }
})

// Id que llega en la URL desde el botón Calcular del sector
function queryId(name: string): number {
  return Number(route.query[name])
}

// Carga sectores y campañas del escenario; arranca con la campaña actual
async function loadScenario(preselectedUnit?: number, preselectedSeason?: number) {
  unitId.value = undefined
  seasonId.value = undefined
  if (!scenarioId.value) return
  loading.value = true
  error.value = ''
  try {
    ;[seasons.value, units.value] = await Promise.all([
      listSeasons(scenarioId.value),
      listProductionUnits(scenarioId.value),
    ])
    unitId.value = units.value.find((unit) => unit.id === preselectedUnit)?.id
    seasonId.value = pickSeason(seasons.value, preselectedSeason)?.id
  } catch {
    error.value = 'No se pudieron cargar los sectores y las campañas.'
  } finally {
    loading.value = false
  }
}

onMounted(async () => {
  try {
    ;[scenarios.value, categories.value] = await Promise.all([
      listScenarios(),
      listAnimalCategories(),
    ])
  } catch {
    error.value = 'No se pudieron cargar los escenarios.'
    loading.value = false
    return
  }
  scenarioId.value = (
    scenarios.value.find((scenario) => scenario.id === queryId('scenario')) ??
    scenarios.value.find((scenario) => scenario.is_main)
  )?.id
  await loadScenario(queryId('unit'), queryId('season'))
  loading.value = false
})

function calculate() {
  router.push({
    name: 'carrying-capacity-result',
    params: { scenarioId: scenarioId.value, unitId: unitId.value, seasonId: seasonId.value },
  })
}
</script>

<template>
  <div class="page">
    <PageHeader
      title="Calcular receptividad"
      back="/calculators"
      back-label="Volver a Calculadoras"
    />
    <nav class="breadcrumb desktop-only" aria-label="Ubicación">
      <RouterLink to="/calculators">Calculadoras</RouterLink>
      <span aria-hidden="true">›</span>
      <span aria-current="page">Receptividad</span>
    </nav>
    <p v-if="rainfallSaved" class="saved" role="status">
      Lluvia guardada.{{ ready ? ' Ya se puede calcular.' : '' }}
    </p>
    <form class="layout" @submit.prevent="calculate">
      <fieldset class="panel choose">
        <legend class="desktop-only">Qué calcular</legend>
        <div class="field">
          <label for="calc-scenario">Escenario</label>
          <select
            id="calc-scenario"
            v-model="scenarioId"
            :disabled="loading"
            @change="loadScenario()"
          >
            <option v-for="scenario in scenarios" :key="scenario.id" :value="scenario.id">
              {{ scenario.name }}
            </option>
          </select>
        </div>
        <div class="field-row">
          <div class="field">
            <label for="calc-unit">Sector</label>
            <select id="calc-unit" v-model="unitId" :disabled="loading">
              <option v-for="unit in units" :key="unit.id" :value="unit.id">
                {{ unit.name }}
              </option>
            </select>
          </div>
          <div class="field">
            <label for="calc-season">Campaña</label>
            <select id="calc-season" v-model="seasonId" :disabled="loading">
              <option v-for="season in seasons" :key="season.id" :value="season.id">
                {{ seasonName(season.start_date, season.end_date) }}
                {{ season.is_current ? '(actual)' : '' }}
              </option>
            </select>
          </div>
        </div>
        <p v-if="error" class="error" role="alert">{{ error }}</p>
      </fieldset>
      <section v-if="calculationData" class="panel calculation-data" aria-labelledby="data-heading">
        <div class="data-heading">
          <h2 id="data-heading">Datos del cálculo</h2>
          <span v-if="ready" class="tag complete">
            <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
              <path d="M5 12l5 5 9-10" />
            </svg>
            Completos
          </span>
        </div>
        <dl class="data-list">
          <div v-for="row in calculationData" :key="row.label">
            <dt>
              <svg
                v-if="row.value !== undefined"
                class="ok-icon"
                viewBox="0 0 24 24"
                width="20"
                height="20"
                aria-hidden="true"
              >
                <path d="M5 12l5 5 9-10" />
              </svg>
              {{ row.label }}
            </dt>
            <dd>
              <ul v-if="row.animals?.length">
                <li v-for="animal in row.animals" :key="animal.id">
                  <span>{{ animal.name }}</span> <span>{{ animal.quantity }}</span>
                </li>
              </ul>
              <template v-else-if="row.value">{{ row.value }}</template>
              <span v-else class="tag warn">Falta</span>
            </dd>
            <RouterLink v-if="row.value === undefined" :to="row.to">
              Cargar <span class="visually-hidden">{{ row.load }}</span>
            </RouterLink>
          </div>
        </dl>
      </section>
      <div class="submit-bar">
        <button class="btn btn-primary" type="submit" :disabled="!ready">Calcular</button>
      </div>
    </form>
  </div>
</template>

<style scoped>
.breadcrumb {
  display: flex;
  gap: 8px;
  color: var(--color-text-muted);
}

.saved {
  padding: 12px 16px;
  border-radius: 12px;
  background: var(--color-brand-soft);
  color: var(--color-success);
  font-weight: 600;
}

.layout {
  display: contents;
}

.choose {
  display: grid;
  gap: 14px;
  margin: 0;
}

.choose legend {
  float: left;
  margin-bottom: 4px;
  font-size: 1.2rem;
  font-weight: 700;
}

/* Dos columnas solo si cada una tiene al menos 10rem; si no, una debajo de la otra */
.field-row {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(10rem, 1fr));
  gap: 12px;
}

.calculation-data {
  padding: 0;
  overflow: hidden;
}

.data-heading {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  padding: 16px 20px 8px;
}

.calculation-data .data-list {
  border: 0;
  border-radius: 0;
}

.data-list dt {
  display: flex;
  align-items: center;
  gap: 8px;
}

svg path {
  fill: none;
  stroke: currentColor;
  stroke-width: 2.4;
  stroke-linecap: round;
  stroke-linejoin: round;
}

.ok-icon {
  flex: none;
  color: var(--color-success);
}

.complete {
  background: var(--color-brand-soft);
  color: var(--color-success);
}

/* Celular: «Calcular» queda abajo, siempre a mano */
.submit-bar {
  position: sticky;
  bottom: calc(var(--nav-height) + env(safe-area-inset-bottom));
  z-index: 800;
  margin: auto -16px 0;
  padding: 12px 16px;
  border-top: 1px solid var(--color-border);
  background: var(--color-background);
}

.submit-bar .btn {
  width: 100%;
}

/* Computadora: «Qué calcular» a la izquierda y los datos a la derecha */
@media (min-width: 768px) {
  .layout {
    display: grid;
    grid-template-columns: minmax(280px, 380px) minmax(0, 1fr);
    grid-template-areas:
      'choose data'
      'submit data';
    gap: 0 24px;
    align-items: start;
  }

  .choose {
    grid-area: choose;
    border-bottom-left-radius: 0;
    border-bottom-right-radius: 0;
    border-bottom: 0;
  }

  .field-row {
    grid-template-columns: minmax(0, 1fr);
  }

  .calculation-data {
    grid-area: data;
  }

  .data-heading {
    padding: 24px 24px 8px;
  }

  .submit-bar {
    grid-area: submit;
    position: static;
    margin: 0;
    padding: 0 24px 24px;
    border: 1px solid var(--color-border);
    border-top: 0;
    border-radius: 0 0 16px 16px;
    background: var(--color-surface);
  }
}

/* Pantallas medianas: con el menú lateral no entran dos columnas */
@media (min-width: 768px) and (max-width: 1099px) {
  .layout {
    grid-template-columns: minmax(0, 1fr);
    grid-template-areas:
      'choose'
      'submit'
      'data';
    row-gap: 0;
  }

  .calculation-data {
    margin-top: 24px;
  }
}
</style>
