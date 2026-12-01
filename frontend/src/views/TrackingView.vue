<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import AddSeason from '@/components/AddSeason.vue'
import AppModal from '@/components/AppModal.vue'
import PageHeader from '@/components/PageHeader.vue'
import HistoryCharts from '@/components/HistoryCharts.vue'
import { getUnitHistory, type HistoryEntry } from '@/api/history'
import { listProductionUnits, type ProductionUnit } from '@/api/productionUnits'
import { listScenarios, listSeasons, type Scenario, type Season } from '@/api/scenarios'
import { routeId } from '@/utils/farm'
import { comparisonRows, headCount, historyCategories, percent } from '@/utils/history'
import { seasonName } from '@/utils/season'

const route = useRoute()
const router = useRouter()
const scenario = ref<Scenario>()
const units = ref<ProductionUnit[]>([])
const seasons = ref<Season[]>([])
const entries = ref<HistoryEntry[]>([])
const loading = ref(true)
const error = ref('')
const historyLoading = ref(false)
const historyError = ref('')
// Campaña anterior recién agregada, para ofrecer cargarle los datos
const created = ref<Season>()
const addingSeason = ref(false)
// Celular: la comparación con la campaña anterior o la evolución completa
const view = ref<'compare' | 'evolution'>('compare')
let historyVersion = 0

// El sector elegido queda en la dirección (?unit=) para volver a él; sin uno válido, el primero
const selected = computed(
  () => units.value.find((unit) => unit.id === routeId(route.query.unit)) ?? units.value[0],
)
const selectedId = computed({
  get: () => selected.value?.id,
  set: (id) => void router.replace({ query: { unit: id } }),
})
const categories = computed(() => historyCategories(entries.value))
const labels = computed(() => entries.value.map((entry) => entryName(entry)))
// La campaña más nueva contra la anterior; undefined si hay una sola
const comparison = computed(() => {
  const count = entries.value.length
  if (count < 2) return undefined
  return comparisonRows(entries.value[count - 1]!, entries.value[count - 2]!, categories.value)
})

function entryName(entry: HistoryEntry): string {
  const season = seasons.value.find((item) => item.id === entry.season_id)
  return season ? seasonName(season.start_date, season.end_date) : String(entry.start_year)
}

function cell(value: number | null, unit = ''): string {
  return value === null ? '—' : `${value.toLocaleString('es-AR')}${unit}`
}

async function load() {
  loading.value = true
  error.value = ''
  try {
    const scenarios = await listScenarios()
    // Seguimiento muestra el escenario principal
    scenario.value = scenarios.find((item) => item.is_main) ?? scenarios[0]
    if (scenario.value)
      [units.value, seasons.value] = await Promise.all([
        listProductionUnits(scenario.value.id),
        listSeasons(scenario.value.id),
      ])
  } catch {
    error.value = 'No se pudo cargar el seguimiento. Volver a intentar.'
  } finally {
    loading.value = false
  }
}

// Con refresh se mantiene lo que ya se ve, para que la página no salte
async function loadHistory(refresh = false) {
  const unit = selected.value
  const version = ++historyVersion
  historyError.value = ''
  if (!refresh) {
    entries.value = []
    historyLoading.value = Boolean(unit)
  }
  if (!unit) return
  try {
    const loaded = await getUnitHistory(unit.id)
    if (version === historyVersion) entries.value = loaded
  } catch {
    if (version === historyVersion)
      historyError.value = 'No se pudo cargar la evolución del sector.'
  } finally {
    if (version === historyVersion) historyLoading.value = false
  }
}

async function onSeasonCreated(season: Season) {
  addingSeason.value = false
  created.value = season
  if (!scenario.value) return
  try {
    seasons.value = await listSeasons(scenario.value.id)
  } catch {
    seasons.value = [season, ...seasons.value]
  }
  await loadHistory(true)
}

watch(selected, () => loadHistory())
onMounted(load)
</script>

<template>
  <div class="page">
    <PageHeader
      title="Seguimiento"
      :subtitle="
        scenario ? `${scenario.name}${scenario.is_main ? ', escenario principal' : ''}` : undefined
      "
    >
      <template v-if="scenario && selected" #actions>
        <button type="button" class="btn desktop-only" @click="addingSeason = true">
          Cargar una campaña anterior
        </button>
        <div class="field desktop-only">
          <label for="unit-select">Sector</label>
          <select id="unit-select" v-model="selectedId">
            <option v-for="unit in units" :key="unit.id" :value="unit.id">{{ unit.name }}</option>
          </select>
        </div>
      </template>
    </PageHeader>

    <p v-if="loading" class="hint" role="status">Cargando…</p>
    <div v-else-if="error" class="panel" role="alert">
      <p class="error">{{ error }}</p>
      <button type="button" class="btn" @click="load">Reintentar</button>
    </div>
    <p v-else-if="!scenario" class="hint">
      Todavía no hay un escenario. <RouterLink to="/farm">Crearlo en Mi campo</RouterLink>.
    </p>
    <p v-else-if="!selected" class="hint">
      El escenario todavía no tiene sectores.
      <RouterLink :to="{ name: 'scenario', params: { scenarioId: scenario.id } }">
        Dibujar uno en Mi campo
      </RouterLink>
      .
    </p>
    <template v-else>
      <div class="field mobile-only">
        <label for="unit-select-mobile">Sector</label>
        <select id="unit-select-mobile" v-model="selectedId">
          <option v-for="unit in units" :key="unit.id" :value="unit.id">{{ unit.name }}</option>
        </select>
      </div>
      <div class="segmented mobile-only" role="group" aria-label="Qué ver">
        <button type="button" :aria-pressed="view === 'compare'" @click="view = 'compare'">
          Comparación
        </button>
        <button type="button" :aria-pressed="view === 'evolution'" @click="view = 'evolution'">
          Evolución
        </button>
      </div>

      <p v-if="created" class="created" role="status">
        Se agregó la campaña {{ seasonName(created.start_date, created.end_date) }}. Falta cargar
        <RouterLink
          :to="{
            name: 'sector',
            params: { scenarioId: scenario.id, unitId: selected.id },
            query: { season: created.id },
          }"
        >
          el rodeo del sector
        </RouterLink>
        y
        <RouterLink
          :to="{
            name: 'scenario',
            params: { scenarioId: scenario.id },
            query: { season: created.id },
          }"
        >
          la lluvia
        </RouterLink>
        de esa campaña.
      </p>

      <p v-if="historyLoading" class="hint" role="status">Cargando la evolución del sector…</p>
      <div v-else-if="historyError" class="panel" role="alert">
        <p class="error">{{ historyError }}</p>
        <button type="button" class="btn" @click="loadHistory()">Reintentar</button>
      </div>
      <template v-else>
        <!-- Celular: la campaña más nueva contra la anterior -->
        <section
          class="panel comparison mobile-only"
          :class="{ hidden: view !== 'compare' }"
          aria-label="Comparación con la campaña anterior"
        >
          <template v-if="comparison">
            <p class="hint">
              Campaña {{ labels[labels.length - 1] }} contra {{ labels[labels.length - 2] }}
            </p>
            <dl>
              <div v-for="row in comparison" :key="row.label">
                <dt>{{ row.label }}</dt>
                <dd>
                  <strong>{{ row.value }}</strong>
                  <span v-if="row.change" class="hint">{{ row.change }}</span>
                </dd>
              </div>
            </dl>
          </template>
          <div v-else class="empty">
            <svg viewBox="0 0 24 24" width="48" height="48" aria-hidden="true">
              <path
                d="M4 20V4M4 20h16M8 16l4-5 3 3 5-6"
                fill="none"
                stroke="currentColor"
                stroke-width="1.6"
                stroke-linecap="round"
                stroke-linejoin="round"
              />
            </svg>
            <h2>Todavía no hay una campaña anterior</h2>
            <p class="hint">Hace falta cargar una campaña anterior.</p>
          </div>
        </section>

        <div class="evolution" :class="{ 'hidden-mobile': view !== 'evolution' }">
          <HistoryCharts :entries="entries" :labels="labels" />

          <section class="panel table-panel" aria-labelledby="table-title">
            <h2 id="table-title">Datos por campaña</h2>
            <div class="table-wrap">
              <table class="data-table">
                <thead>
                  <tr>
                    <th scope="col">Campaña</th>
                    <th
                      v-for="category in categories"
                      :key="category.id"
                      scope="col"
                      class="number"
                    >
                      {{ category.name }}
                    </th>
                    <th scope="col" class="number">Destete</th>
                    <th scope="col" class="number">Reposición</th>
                    <th scope="col" class="number">Lluvia</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="(entry, index) in entries" :key="entry.season_id">
                    <td>
                      <RouterLink
                        :to="{
                          name: 'sector',
                          params: { scenarioId: scenario.id, unitId: selected.id },
                          query: { season: entry.season_id },
                        }"
                      >
                        {{ labels[index] }}
                      </RouterLink>
                    </td>
                    <td v-for="category in categories" :key="category.id" class="number">
                      {{ cell(headCount(entry, category.id)) }}
                    </td>
                    <td class="number">{{ cell(percent(entry.weaning_rate), ' %') }}</td>
                    <td class="number">{{ cell(percent(entry.replacement_rate), ' %') }}</td>
                    <td class="number">{{ cell(entry.rainfall_mm, ' mm') }}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>
        </div>
      </template>

      <button type="button" class="btn mobile-only" @click="addingSeason = true">
        <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
          <path
            d="M12 5v14M5 12h14"
            fill="none"
            stroke="currentColor"
            stroke-width="2.2"
            stroke-linecap="round"
          />
        </svg>
        Cargar una campaña anterior
      </button>

      <AppModal
        v-if="addingSeason"
        title="Cargar una campaña anterior"
        @close="addingSeason = false"
      >
        <AddSeason
          previous
          :scenario-id="scenario.id"
          :seasons="seasons"
          @created="onSeasonCreated"
        >
          <template #actions>
            <button type="button" class="btn" @click="addingSeason = false">Cancelar</button>
          </template>
        </AddSeason>
      </AppModal>
    </template>
  </div>
</template>

<style scoped>
.created {
  padding: 12px 16px;
  border-radius: 12px;
  background: var(--color-brand-soft);
}

.comparison dl {
  display: grid;
  margin: 8px 0 0;
}

.comparison dl > div {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  min-height: 56px;
  padding: 8px 0;
  border-top: 1px solid var(--color-border);
}

.comparison dd {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  margin: 0;
}

.comparison strong {
  font-size: 1.2rem;
  font-variant-numeric: tabular-nums;
}

.comparison dd .hint {
  font-size: 0.9rem;
}

.empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
  padding: 12px 0;
  color: var(--color-text-muted);
  text-align: center;
}

.empty h2 {
  color: var(--color-text);
}

.evolution {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.table-panel {
  display: grid;
  gap: 12px;
}

.table-panel h2 {
  font-size: 1.2rem;
}

@media (max-width: 767px) {
  .hidden,
  .hidden-mobile {
    display: none !important;
  }
}

@media (min-width: 768px) {
  .evolution {
    gap: 24px;
  }

  .table-panel {
    padding: 24px;
  }
}
</style>
