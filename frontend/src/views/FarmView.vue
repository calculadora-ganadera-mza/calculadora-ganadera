<script setup lang="ts">
import { ref, watch } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import PageHeader from '@/components/PageHeader.vue'
import AppModal from '@/components/AppModal.vue'
import ScenarioForm from '@/components/ScenarioForm.vue'
import { ApiError } from '@/api/errors'
import {
  listScenarios,
  listSeasons,
  updateScenario,
  type Scenario,
  type Season,
} from '@/api/scenarios'
import { listProductionUnits } from '@/api/productionUnits'
import { hectares } from '@/utils/farm'
import { seasonName } from '@/utils/season'

interface ScenarioRow extends Scenario {
  unitCount: number
  areaHa: number
  lastSeason?: Season
}

const route = useRoute()
const router = useRouter()
const rows = ref<ScenarioRow[]>([])
const loading = ref(true)
const loadError = ref('')
const actionError = ref('')
const creating = ref(false)
const markingId = ref<number | null>(null)
let loadVersion = 0

async function toRow(scenario: Scenario): Promise<ScenarioRow> {
  const [units, seasons] = await Promise.all([
    listProductionUnits(scenario.id),
    listSeasons(scenario.id),
  ])
  return {
    ...scenario,
    unitCount: units.length,
    areaHa: units.reduce((total, unit) => total + unit.area_ha, 0),
    // El servidor las devuelve ordenadas por año
    lastSeason: seasons[seasons.length - 1],
  }
}

async function load() {
  const version = ++loadVersion
  loading.value = true
  loadError.value = ''
  actionError.value = ''
  try {
    const scenarios = await listScenarios()
    if (version !== loadVersion) return
    // Al entrar a Mi campo, se abre directamente el escenario principal
    if (route.name === 'farm' && scenarios.length > 0) {
      const main = scenarios.find((scenario) => scenario.is_main) ?? scenarios[0]!
      await router.replace({ name: 'scenario', params: { scenarioId: main.id } })
      return
    }
    const loadedRows = await Promise.all(scenarios.map(toRow))
    if (version !== loadVersion) return
    rows.value = loadedRows
  } catch {
    if (version === loadVersion) loadError.value = 'No se pudieron cargar los escenarios.'
  } finally {
    if (version === loadVersion) loading.value = false
  }
}

async function markAsMain(row: ScenarioRow) {
  markingId.value = row.id
  actionError.value = ''
  try {
    const updated = await updateScenario(row.id, { is_main: true })
    rows.value = rows.value.map((item) => ({
      ...item,
      is_main: item.id === updated.id,
    }))
  } catch (err) {
    actionError.value =
      err instanceof ApiError ? err.message : 'No se pudo marcar el escenario como principal.'
  } finally {
    markingId.value = null
  }
}

function onCreated(scenario: Scenario) {
  creating.value = false
  void router.push({ name: 'scenario', params: { scenarioId: scenario.id } })
}

watch(() => route.name, load, { immediate: true })
</script>

<template>
  <div class="page">
    <PageHeader title="Mi campo">
      <template v-if="rows.length" #actions>
        <button type="button" class="btn btn-primary" @click="creating = true">
          <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
            <path
              d="M12 5v14M5 12h14"
              fill="none"
              stroke="currentColor"
              stroke-width="2.4"
              stroke-linecap="round"
            />
          </svg>
          Nuevo escenario
        </button>
      </template>
    </PageHeader>
    <p v-if="loading" class="hint" role="status">Cargando…</p>
    <div v-else-if="loadError" class="panel" role="alert">
      <p class="error">{{ loadError }}</p>
      <button type="button" class="btn" @click="load">Reintentar</button>
    </div>
    <template v-else-if="rows.length">
      <p v-if="actionError" class="error" role="alert">{{ actionError }}</p>
      <section class="scenarios-panel">
        <table class="data-table stack-table">
          <caption class="visually-hidden">
            Escenarios
          </caption>
          <thead>
            <tr>
              <th scope="col">Escenario</th>
              <th scope="col" class="number">Sectores</th>
              <th scope="col" class="number">Superficie</th>
              <th scope="col">Última campaña</th>
              <th scope="col"><span class="visually-hidden">Acciones</span></th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="row in rows" :key="row.id">
              <td class="row-title">
                <span class="name-cell">
                  <RouterLink :to="{ name: 'scenario', params: { scenarioId: row.id } }">
                    {{ row.name }}
                  </RouterLink>
                  <span v-if="row.is_main" class="tag main-tag">
                    <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
                      <path
                        d="M9 3h6l-1 6 4 4H6l4-4-1-6zM12 13v8"
                        fill="none"
                        stroke="currentColor"
                        stroke-width="2"
                        stroke-linecap="round"
                        stroke-linejoin="round"
                      />
                    </svg>
                    Principal
                  </span>
                </span>
              </td>
              <td class="number" data-label="Sectores">{{ row.unitCount }}</td>
              <td class="number" data-label="Superficie">{{ hectares(row.areaHa) }} ha</td>
              <td data-label="Campaña">
                {{
                  row.lastSeason
                    ? seasonName(row.lastSeason.start_date, row.lastSeason.end_date)
                    : '—'
                }}
              </td>
              <td class="row-actions">
                <button
                  v-if="!row.is_main"
                  type="button"
                  class="btn"
                  :disabled="markingId !== null"
                  @click="markAsMain(row)"
                >
                  {{ markingId === row.id ? 'Guardando…' : 'Marcar como principal' }}
                  <span class="visually-hidden"> {{ row.name }}</span>
                </button>
              </td>
            </tr>
          </tbody>
        </table>
      </section>
    </template>
    <div v-else class="empty panel">
      <p>Para empezar, crear un escenario.</p>
      <button type="button" class="btn btn-primary" @click="creating = true">
        Nuevo escenario
      </button>
    </div>
    <AppModal v-if="creating" title="Nuevo escenario" @close="creating = false">
      <ScenarioForm @created="onCreated">
        <template #actions>
          <button type="button" class="btn" @click="creating = false">Cancelar</button>
        </template>
      </ScenarioForm>
    </AppModal>
  </div>
</template>

<style scoped>
.name-cell {
  display: inline-flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 12px;
}

.name-cell a {
  display: inline-flex;
  align-items: center;
  min-height: 44px;
  font-weight: 700;
}

.main-tag {
  background: var(--color-brand-soft);
  color: var(--color-brand-text);
}

.row-actions {
  text-align: right;
  white-space: nowrap;
}

.empty {
  display: grid;
  justify-items: start;
  gap: 12px;
}

@media (min-width: 768px) {
  .scenarios-panel {
    padding: 8px 24px;
    border: 1px solid var(--color-border);
    border-radius: 16px;
    background: var(--color-surface);
  }

  .name-cell a {
    font-weight: 600;
  }
}
</style>
