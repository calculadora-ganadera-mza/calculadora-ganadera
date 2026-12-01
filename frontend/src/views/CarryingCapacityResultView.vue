<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import {
  calculateCarryingCapacity,
  saveCarryingCapacityCalculation,
  type CalculationKind,
  type CarryingCapacityResult,
} from '@/api/carryingCapacity'
import { ApiError } from '@/api/errors'
import CalculationDetails from '@/components/CalculationDetails.vue'
import CarryingCapacityResults from '@/components/CarryingCapacityResults.vue'
import PageHeader from '@/components/PageHeader.vue'
import HerdDataForm from '@/components/HerdDataForm.vue'
import { listAnimalCategories, listHerds, type AnimalCategory, type HerdData } from '@/api/herds'
import { listProductionUnits, type ProductionUnit } from '@/api/productionUnits'
import { listScenarios, listSeasons, type Scenario, type Season } from '@/api/scenarios'
import { seasonName } from '@/utils/season'

const route = useRoute()
const scenario = ref<Scenario>()
const season = ref<Season>()
const unit = ref<ProductionUnit>()
const campaignHerd = ref<HerdData>()
const categories = ref<AnimalCategory[]>([])
// Dato de la campaña que falta cargar antes de calcular
const missing = ref<'rainfall' | 'herd'>()
const result = ref<CarryingCapacityResult>()
const loading = ref(true)
const error = ref('')
const savingKind = ref<CalculationKind | null>(null)
// Evita guardar de nuevo los mismos valores y desactiva ambos botones tras guardar
const alreadySaved = ref(false)
const saveMessage = ref('')
const saveError = ref('')
const simulation = ref<{
  rainfallMm: number | ''
  bullsPer100Cows: number | ''
  busy: boolean
  dirty: boolean
  error: string
  calculated?: {
    result: CarryingCapacityResult
    rainfallMm: number
    herd: HerdData
    bullsPer100Cows?: number
  }
}>()

// En modo simulación solo se puede guardar un resultado recién recalculado
const canSave = computed(
  () => !simulation.value || (!!simulation.value.calculated && !simulation.value.dirty),
)

// Dónde se cambia cada dato usado. Con valores simulados no hay enlaces,
// porque esos valores no están guardados.
const links = computed(() => {
  if (simulation.value?.calculated || !scenario.value || !unit.value || !season.value) return
  return {
    rainfall: {
      name: 'scenario',
      params: { scenarioId: scenario.value.id },
      query: { season: season.value.id },
    },
    sector: {
      name: 'sector',
      params: { scenarioId: scenario.value.id, unitId: unit.value.id },
      query: { season: season.value.id },
    },
  }
})

async function load() {
  loading.value = true
  error.value = ''
  missing.value = undefined
  result.value = undefined
  campaignHerd.value = undefined
  simulation.value = undefined
  alreadySaved.value = false
  saveMessage.value = ''
  saveError.value = ''
  const scenarioId = Number(route.params.scenarioId)
  const unitId = Number(route.params.unitId)
  const seasonId = Number(route.params.seasonId)
  try {
    const [scenarios, seasons, units, herds, animalCategories] = await Promise.all([
      listScenarios(),
      listSeasons(scenarioId),
      listProductionUnits(scenarioId),
      listHerds(seasonId),
      listAnimalCategories(),
    ])
    categories.value = animalCategories
    scenario.value = scenarios.find((item) => item.id === scenarioId)
    season.value = seasons.find((item) => item.id === seasonId)
    unit.value = units.find((item) => item.id === unitId)
    const herd = herds.find((item) => item.production_unit_id === unitId)
    if (!scenario.value || !season.value || !unit.value) {
      error.value = 'No se encontró el escenario, el sector o la campaña elegidos.'
    } else if (!season.value.rainfall_mm) {
      missing.value = 'rainfall'
    } else if (!herd) {
      missing.value = 'herd'
    } else {
      campaignHerd.value = herd
      result.value = await calculateCarryingCapacity(unitId, {
        ...herd,
        rainfall_mm: season.value.rainfall_mm,
      })
    }
  } catch (err) {
    error.value = err instanceof ApiError ? err.message : 'No se pudo calcular.'
  } finally {
    loading.value = false
  }
}

function startSimulation() {
  if (!season.value?.rainfall_mm) return
  alreadySaved.value = false
  saveMessage.value = ''
  saveError.value = ''
  simulation.value = {
    rainfallMm: season.value.rainfall_mm,
    bullsPer100Cows: '',
    busy: false,
    dirty: true,
    error: '',
  }
}

function markSimulationDirty() {
  if (!simulation.value) return
  simulation.value.dirty = true
  alreadySaved.value = false
  saveMessage.value = ''
  saveError.value = ''
}

function exitSimulation() {
  simulation.value = undefined
  alreadySaved.value = false
  saveMessage.value = ''
  saveError.value = ''
}

async function saveCalculation(kind: CalculationKind) {
  if (
    !unit.value ||
    !season.value ||
    !campaignHerd.value ||
    savingKind.value ||
    !canSave.value ||
    alreadySaved.value
  )
    return
  const simulated = simulation.value?.calculated
  const rainfallMm = simulated?.rainfallMm ?? season.value.rainfall_mm
  if (!rainfallMm) return
  const activeHerd = simulated?.herd ?? campaignHerd.value

  savingKind.value = kind
  saveMessage.value = ''
  saveError.value = ''
  try {
    const saved = await saveCarryingCapacityCalculation(unit.value.id, {
      season_id: season.value.id,
      kind,
      input: {
        ...activeHerd,
        rainfall_mm: rainfallMm,
        ...(simulated?.bullsPer100Cows === undefined
          ? {}
          : { bulls_per_100_cows: simulated.bullsPer100Cows }),
      },
    })
    if (simulated) {
      simulated.result = saved.result
    } else {
      result.value = saved.result
    }
    alreadySaved.value = true
    saveMessage.value =
      kind === 'result' ? 'Guardado como resultado de la campaña.' : 'Guardado como simulación.'
  } catch (err) {
    saveError.value = err instanceof ApiError ? err.message : 'No se pudo guardar el cálculo.'
  } finally {
    savingKind.value = null
  }
}

async function recalculate(herd: HerdData) {
  const draft = simulation.value
  if (!draft || !unit.value || draft.busy) return
  const { rainfallMm, bullsPer100Cows } = draft
  if (rainfallMm === '' || !Number.isFinite(rainfallMm) || rainfallMm <= 0) {
    draft.error = 'La lluvia tiene que ser mayor que cero.'
    return
  }
  if (bullsPer100Cows !== '' && (!Number.isFinite(bullsPer100Cows) || bullsPer100Cows <= 0)) {
    draft.error = 'Los toros cada 100 vacas tienen que ser más que cero, o el campo queda vacío.'
    return
  }

  draft.busy = true
  try {
    const result = await calculateCarryingCapacity(unit.value.id, {
      ...herd,
      rainfall_mm: rainfallMm,
      ...(bullsPer100Cows === '' ? {} : { bulls_per_100_cows: bullsPer100Cows }),
    })
    draft.calculated = {
      result,
      rainfallMm,
      herd,
      ...(bullsPer100Cows === '' ? {} : { bullsPer100Cows }),
    }
    draft.dirty = false
    alreadySaved.value = false
    saveMessage.value = ''
    saveError.value = ''
  } catch (err) {
    draft.error = err instanceof ApiError ? err.message : 'No se pudo simular. Volver a intentar.'
  } finally {
    draft.busy = false
  }
}

onMounted(load)
</script>

<template>
  <div class="page">
    <PageHeader
      title="Receptividad"
      :subtitle="
        unit && season
          ? [unit.name, `Campaña ${seasonName(season.start_date, season.end_date)}`]
          : []
      "
      back="/calculators/carrying-capacity"
      back-label="Volver a Calcular"
    />
    <nav class="breadcrumb desktop-only" aria-label="Ubicación">
      <RouterLink to="/calculators">Calculadoras</RouterLink>
      <span aria-hidden="true">›</span>
      <span>Receptividad</span>
      <template v-if="scenario && unit && season">
        <span aria-hidden="true">›</span>
        <RouterLink
          :to="{
            name: 'scenario',
            params: { scenarioId: scenario.id },
            query: { season: season.id },
          }"
        >
          {{ scenario.name }}
        </RouterLink>
        <span aria-hidden="true">›</span>
        <RouterLink
          :to="{
            name: 'sector',
            params: { scenarioId: scenario.id, unitId: unit.id },
            query: { season: season.id },
          }"
        >
          {{ unit.name }}
        </RouterLink>
      </template>
    </nav>
    <p v-if="loading" class="hint" role="status">Calculando…</p>
    <div v-else-if="error" class="panel" role="alert">
      <p class="error">{{ error }}</p>
      <button type="button" class="btn" @click="load">Reintentar</button>
    </div>
    <p v-else-if="missing === 'rainfall' && scenario && season" class="missing" role="alert">
      Para calcular falta cargar la lluvia de la campaña anterior.
      <RouterLink
        :to="{
          name: 'scenario',
          params: { scenarioId: scenario.id },
          query: { season: season.id },
        }"
      >
        Cargarla en Mi campo
      </RouterLink>
    </p>
    <p v-else-if="missing === 'herd' && scenario && unit" class="missing" role="alert">
      Para calcular falta cargar los datos de la campaña del sector.
      <RouterLink
        :to="{
          name: 'sector',
          params: { scenarioId: scenario.id, unitId: unit.id },
          query: { season: season?.id },
        }"
      >
        Cargarlos en el sector
      </RouterLink>
    </p>
    <template v-else-if="result && season?.rainfall_mm">
      <div v-if="simulation" class="simulation-notice">
        <div>
          <strong>Modo simulación</strong>
          <p>Los cambios de la simulación son temporales.</p>
        </div>
        <button class="btn simulate-button" type="button" @click="exitSimulation">
          Volver a mis datos
        </button>
      </div>
      <section
        v-if="simulation"
        class="simulation-panel"
        aria-labelledby="simulation-title"
        @input="markSimulationDirty"
        @change="markSimulationDirty"
      >
        <h2 id="simulation-title">Valores simulados</h2>
        <HerdDataForm
          class="simulation-form"
          :categories="categories"
          id-prefix="simulation"
          :initial="campaignHerd"
          :season="season"
          :busy="simulation.busy"
          :action="simulation.busy ? 'Recalculando…' : 'Recalcular'"
          :error="simulation.error"
          @attempt="simulation.error = ''"
          @submit="recalculate"
        >
          <fieldset class="simulation-inputs" :disabled="simulation.busy">
            <legend>Parámetros del cálculo</legend>
            <label>
              Lluvia de la campaña anterior (mm)
              <input
                v-model.number="simulation.rainfallMm"
                required
                type="number"
                min="0"
                step="any"
              />
            </label>
            <label>
              Toros cada 100 vacas (opcional)
              <input v-model.number="simulation.bullsPer100Cows" type="number" min="0" step="any" />
            </label>
          </fieldset>
        </HerdDataForm>
      </section>
      <div class="save-bar" :class="{ 'in-simulation': simulation }">
        <div class="save-actions">
          <button
            v-if="!simulation"
            class="btn simulate-button"
            type="button"
            @click="startSimulation"
          >
            <span class="mobile-only">Simular</span>
            <span class="desktop-only">Simular otros valores</span>
          </button>
          <button
            class="btn btn-primary"
            type="button"
            :disabled="savingKind !== null || !canSave || alreadySaved"
            @click="saveCalculation('result')"
          >
            <template v-if="savingKind === 'result'">Guardando…</template>
            <template v-else>
              <span class="desktop-only">Guardar como resultado de la campaña</span>
              <span class="mobile-only">Guardar resultado</span>
            </template>
          </button>
          <button
            v-if="simulation"
            class="btn"
            type="button"
            :disabled="savingKind !== null || !canSave || alreadySaved"
            @click="saveCalculation('simulation')"
          >
            <template v-if="savingKind === 'simulation'">Guardando…</template>
            <template v-else>
              <span class="desktop-only">Guardar como simulación</span>
              <span class="mobile-only">Guardar simulación</span>
            </template>
          </button>
        </div>
        <p v-if="!canSave" class="hint save-hint">
          Para guardar la simulación, primero hay que recalcularla.
        </p>
        <p v-if="saveMessage" class="saved-notice" role="status">{{ saveMessage }}</p>
        <p v-if="saveError" class="error" role="alert">{{ saveError }}</p>
      </div>
      <CarryingCapacityResults
        :result="simulation?.calculated?.result ?? result"
        :rainfall-mm="simulation?.calculated?.rainfallMm ?? season.rainfall_mm"
      >
        <template v-if="campaignHerd" #details>
          <CalculationDetails
            :result="simulation?.calculated?.result ?? result"
            :rainfall-mm="simulation?.calculated?.rainfallMm ?? season.rainfall_mm"
            :herd="simulation?.calculated?.herd ?? campaignHerd"
            :categories="categories"
            :bulls-per100-cows="simulation?.calculated?.bullsPer100Cows"
            :links="links"
          />
        </template>
      </CarryingCapacityResults>
    </template>
  </div>
</template>

<style scoped>
.breadcrumb {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  color: var(--color-text-muted);
}

.missing a {
  font-weight: 600;
}

.simulation-notice,
.simulation-panel {
  padding: 16px 20px;
  border: 1px solid var(--color-border);
  border-radius: 16px;
}

.simulation-notice {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  align-items: center;
  justify-content: space-between;
  border-color: var(--color-warning-border);
  background: var(--color-warning-soft);
}

.simulation-notice p {
  margin-top: 4px;
}

.simulation-panel {
  display: grid;
  gap: 12px;
  background: var(--color-surface);
}

.simulation-panel h2 {
  font-size: 1.2rem;
}

.simulation-form :deep(fieldset) {
  min-width: 0;
}

.simulation-inputs {
  display: grid;
  gap: 14px;
  min-width: 0;
  margin: 0;
  padding: 0 0 16px;
  border: 0;
  border-bottom: 1px solid var(--color-border);
}

.simulation-inputs legend {
  margin-bottom: 10px;
  padding: 0;
  font-size: 1.1rem;
  font-weight: 700;
}

.simulation-inputs label {
  display: grid;
  gap: 6px;
  font-weight: 600;
}

.simulation-inputs input {
  width: 100%;
  min-height: 48px;
  padding: 0 14px;
  border: 1.5px solid var(--color-field-border);
  border-radius: 10px;
  background: var(--color-surface);
  color: var(--color-text);
  font: inherit;
  font-weight: 400;
}

/* Guardar: en el celular queda abajo, siempre a mano */
.save-bar {
  order: 10;
  position: sticky;
  bottom: calc(var(--nav-height) + env(safe-area-inset-bottom));
  z-index: 800;
  display: grid;
  gap: 8px;
  margin: auto -16px 0;
  padding: 12px 16px;
  border-top: 1px solid var(--color-border);
  background: var(--color-background);
}

.save-bar.in-simulation {
  position: static;
  order: 0;
  margin: 0;
  padding: 0;
  border: 0;
  background: none;
}

.save-actions {
  display: flex;
  gap: 10px;
}

.save-actions .btn {
  flex: 1 1 0;
  min-width: 0;
}

.saved-notice {
  color: var(--color-success);
  font-weight: 600;
}

@media (min-width: 768px) {
  .save-bar {
    order: 0;
    position: static;
    margin: 0;
    padding: 0;
    border: 0;
    background: none;
  }

  .save-actions {
    flex-wrap: wrap;
  }

  .save-actions .btn {
    flex: none;
  }
}
</style>
