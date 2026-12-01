<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import AddSeason from '@/components/AddSeason.vue'
import AppModal from '@/components/AppModal.vue'
import FarmBreadcrumb from '@/components/FarmBreadcrumb.vue'
import PageHeader from '@/components/PageHeader.vue'
import SeasonRainfall from '@/components/SeasonRainfall.vue'
import UnitsMap from '@/components/UnitsMap.vue'
import { ApiError } from '@/api/errors'
import { loadScenarioMap, type ScenarioMap } from '@/api/farm'
import { listSeasons, updateScenario, type Season } from '@/api/scenarios'
import { hectares, keepSeason, routeId } from '@/utils/farm'
import { formatDate, pickSeason, seasonName } from '@/utils/season'

const route = useRoute()
const router = useRouter()
const data = ref<ScenarioMap>()
const seasons = ref<Season[]>([])
const loading = ref(true)
// La carga falló y se puede reintentar
const error = ref('')
// La dirección trae un escenario que no existe: reintentar no sirve
const missing = ref('')
const addingSeason = ref(false)
const markingMain = ref(false)
const mainError = ref('')
const renaming = ref(false)
const newName = ref('')
const renameError = ref('')
const savingName = ref(false)
// Celular: el mapa o la lista de sectores, de a uno
const view = ref<'map' | 'sectors'>('map')
// Celular: ventana con las opciones del escenario
const showingOptions = ref(false)
let loadVersion = 0

// La campaña elegida sale de la dirección (?season=); sin una válida, la actual
const selected = computed(() => pickSeason(seasons.value, route.query.season))
// Elegir otra reemplaza la dirección sin sumar un paso al historial
const selectedId = computed({
  get: () => selected.value?.id,
  set: (id) => void router.replace({ query: { season: id } }),
})
// Si se llegó desde la calculadora (?calculate=), el sector que espera la
// lluvia. Solo vale un sector de este escenario. La vuelta se arma con los ids,
// nunca con una dirección que llega en la URL.
const calculator = computed(() => {
  const unit = data.value?.units.find((item) => item.id === routeId(route.query.calculate))
  if (!unit || !data.value || !selected.value) return undefined
  const query = { scenario: data.value.scenario.id, unit: unit.id, season: selected.value.id }
  return {
    unitName: unit.name,
    afterSave: { name: 'carrying-capacity', query: { ...query, rainfall: 'saved' } },
    back: { name: 'carrying-capacity', query },
  }
})
// La leyenda muestra la superficie aprovechable solo si algún sector la tiene
const hasCoverage = computed(() =>
  (data.value?.units ?? []).some((unit) => unit.usable_area_ha > 0),
)
// El servidor las da de la más vieja a la más nueva
const newestFirst = computed(() => [...seasons.value].reverse())
const totalArea = computed(() =>
  (data.value?.units ?? []).reduce((total, unit) => total + unit.area_ha, 0),
)

const totalUsableArea = computed(() =>
  (data.value?.units ?? []).reduce((total, unit) => total + unit.usable_area_ha, 0),
)

// Cantidad de aguadas en palabras, para la lista del celular
function waterPointText(unitId: number): string {
  const count = waterPointCount(unitId)
  if (count === 0) return 'Sin aguadas'
  return count === 1 ? '1 aguada' : `${count} aguadas`
}

function renameFromOptions() {
  showingOptions.value = false
  openRename()
}

async function markMainFromOptions() {
  await markAsMain()
  if (!mainError.value) showingOptions.value = false
}

function waterPointCount(unitId: number): number {
  return (data.value?.waterPoints ?? []).filter((point) => point.production_unit_id === unitId)
    .length
}

async function load() {
  const version = ++loadVersion
  loading.value = true
  error.value = ''
  missing.value = ''
  mainError.value = ''
  data.value = undefined
  const scenarioId = routeId(route.params.scenarioId)
  try {
    const loaded = scenarioId === null ? null : await loadScenarioMap(scenarioId)
    const loadedSeasons = loaded ? await listSeasons(loaded.scenario.id) : []
    if (version !== loadVersion) return
    if (!loaded) {
      missing.value = 'No se encontró el escenario.'
      return
    }
    data.value = loaded
    seasons.value = loadedSeasons
  } catch {
    if (version === loadVersion) error.value = 'No se pudo cargar el escenario. Volver a intentar.'
  } finally {
    if (version === loadVersion) loading.value = false
  }
}

// La campaña nueva queda elegida. Se piden todas de nuevo
// porque la actual puede cambiar con ella
async function onSeasonCreated(created: Season) {
  addingSeason.value = false
  if (!data.value) return
  try {
    seasons.value = await listSeasons(data.value.scenario.id)
  } catch {
    await load()
  }
  selectedId.value = created.id
}

// La lista guarda la lluvia nueva para mostrarla al volver a esta campaña
function onRainfallSaved(saved: Season) {
  seasons.value = seasons.value.map((season) => (season.id === saved.id ? saved : season))
}

async function markAsMain() {
  if (!data.value || data.value.scenario.is_main) return
  markingMain.value = true
  mainError.value = ''
  try {
    const updated = await updateScenario(data.value.scenario.id, { is_main: true })
    data.value = { ...data.value, scenario: updated }
  } catch (err) {
    mainError.value =
      err instanceof ApiError ? err.message : 'No se pudo marcar el escenario como principal.'
  } finally {
    markingMain.value = false
  }
}

function openRename() {
  newName.value = data.value?.scenario.name ?? ''
  renameError.value = ''
  renaming.value = true
}

async function saveName() {
  const current = data.value
  const trimmed = newName.value.trim()
  if (!current) return
  if (!trimmed) {
    renameError.value = 'Falta el nombre del escenario.'
    return
  }
  savingName.value = true
  renameError.value = ''
  try {
    const updated = await updateScenario(current.scenario.id, { name: trimmed })
    data.value = { ...current, scenario: updated }
    renaming.value = false
  } catch (err) {
    renameError.value = err instanceof ApiError ? err.message : 'No se pudo cambiar el nombre.'
  } finally {
    savingName.value = false
  }
}

function openSector(unitId: number) {
  if (!data.value) return
  void router.push({
    name: 'sector',
    params: { scenarioId: data.value.scenario.id, unitId },
    query: keepSeason(route.query),
  })
}

watch(() => route.params.scenarioId, load, { immediate: true })
</script>

<template>
  <div class="page">
    <PageHeader
      :title="data?.scenario.name ?? 'Escenario'"
      :back="{ name: 'scenarios' }"
      back-label="Volver a Mi campo"
    >
      <template v-if="data" #subtitle>
        <span class="mobile-only">{{
          data.scenario.is_main ? 'Escenario principal' : 'Escenario'
        }}</span>
      </template>
      <template v-if="data" #title-extra>
        <span v-if="data.scenario.is_main" class="tag main-tag desktop-only">Principal</span>
        <button type="button" class="text-button desktop-only title-button" @click="openRename">
          Editar nombre
        </button>
        <button
          v-if="!data.scenario.is_main"
          type="button"
          class="text-button desktop-only title-button"
          :disabled="markingMain"
          @click="markAsMain"
        >
          {{ markingMain ? 'Guardando…' : 'Marcar como principal' }}
        </button>
      </template>
      <template v-if="data" #actions>
        <button type="button" class="btn mobile-only" @click="showingOptions = true">
          Opciones
        </button>
        <div class="season-bar desktop-only">
          <div v-if="seasons.length" class="field">
            <label for="season-select">Campaña</label>
            <select id="season-select" v-model="selectedId">
              <option v-for="season in newestFirst" :key="season.id" :value="season.id">
                {{ seasonName(season.start_date, season.end_date) }}
                {{ season.is_current ? '(actual)' : '' }}
              </option>
            </select>
          </div>
          <button type="button" class="btn" @click="addingSeason = true">Nueva campaña</button>
        </div>
      </template>
    </PageHeader>
    <FarmBreadcrumb class="desktop-only" :steps="[{ label: data?.scenario.name ?? 'Escenario' }]" />
    <p v-if="loading" class="hint" role="status">Cargando escenario…</p>
    <p v-else-if="missing" class="error" role="alert">{{ missing }}</p>
    <div v-else-if="error" class="panel" role="alert">
      <p class="error">{{ error }}</p>
      <button type="button" class="btn" @click="load">Reintentar</button>
    </div>
    <template v-else-if="data">
      <p v-if="mainError" class="error" role="alert">{{ mainError }}</p>

      <!-- Celular: campaña, control y mapa, uno debajo del otro. Computadora:
           el mapa y la campaña lado a lado -->
      <div class="overview">
        <section class="panel campaign" aria-label="Campaña elegida">
          <div class="season-row mobile-only">
            <div v-if="seasons.length" class="field grow">
              <label for="season-select-mobile">Campaña</label>
              <select id="season-select-mobile" v-model="selectedId">
                <option v-for="season in newestFirst" :key="season.id" :value="season.id">
                  {{ seasonName(season.start_date, season.end_date) }}
                  {{ season.is_current ? '(actual)' : '' }}
                </option>
              </select>
            </div>
            <button type="button" class="btn" @click="addingSeason = true">Nueva</button>
          </div>
          <template v-if="selected">
            <div class="desktop-only">
              <h2>Campaña {{ seasonName(selected.start_date, selected.end_date) }}</h2>
              <p class="hint">
                Del {{ formatDate(selected.start_date) }} al {{ formatDate(selected.end_date) }}
              </p>
            </div>
            <SeasonRainfall
              :key="selected.id"
              :season-id="selected.id"
              :rainfall-mm="selected.rainfall_mm"
              :calculator="calculator"
              @saved="onRainfallSaved"
            />
          </template>
          <p v-else class="hint">El escenario todavía no tiene campañas.</p>
        </section>

        <div class="segmented mobile-only" role="group" aria-label="Qué ver del escenario">
          <button type="button" :aria-pressed="view === 'map'" @click="view = 'map'">Mapa</button>
          <button type="button" :aria-pressed="view === 'sectors'" @click="view = 'sectors'">
            Sectores ({{ data.units.length }})
          </button>
        </div>

        <section
          class="map-box panel"
          :class="{ 'hidden-mobile': view !== 'map' }"
          aria-label="Mapa del escenario"
        >
          <UnitsMap
            :units="data.units"
            :draft="null"
            :editing-id="null"
            :water-points="data.waterPoints"
            read-only
            show-labels
            @select-unit="openSector"
          />
          <ul v-if="hasCoverage || data.waterPoints.length" class="map-legend">
            <li v-if="data.waterPoints.length"><i class="water-key"></i>Aguada</li>
            <li v-if="hasCoverage"><i class="coverage-key"></i>Superficie aprovechable</li>
            <li class="hint desktop-only">Tocar un sector para abrirlo</li>
          </ul>
        </section>
      </div>

      <section
        class="panel sectors"
        :class="{ 'hidden-mobile': view !== 'sectors' }"
        aria-labelledby="sectors-heading"
      >
        <div class="section-heading">
          <h2 id="sectors-heading">Sectores</h2>
          <p class="hint mobile-only">En total, {{ hectares(totalArea) }} ha</p>
          <RouterLink
            class="btn btn-primary desktop-only"
            :to="{
              name: 'new-sector',
              params: { scenarioId: data.scenario.id },
              query: keepSeason(route.query),
            }"
          >
            Dibujar sector
          </RouterLink>
        </div>
        <table v-if="data.units.length" class="data-table sector-table">
          <thead>
            <tr>
              <th scope="col">Sector</th>
              <th scope="col" class="number">Superficie</th>
              <th scope="col" class="number">Aprovechable</th>
              <th scope="col" class="number">Aguadas</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="unit in data.units" :key="unit.id">
              <td class="name">
                <RouterLink
                  class="row-link"
                  :to="{
                    name: 'sector',
                    params: { scenarioId: data.scenario.id, unitId: unit.id },
                    query: keepSeason(route.query),
                  }"
                >
                  {{ unit.name }}
                </RouterLink>
                <span class="hint mobile-only">{{ waterPointText(unit.id) }}</span>
              </td>
              <td class="number area">{{ hectares(unit.area_ha) }} ha</td>
              <td class="number desktop-cell">{{ hectares(unit.usable_area_ha) }} ha</td>
              <td class="number desktop-cell">{{ waterPointCount(unit.id) }}</td>
            </tr>
          </tbody>
          <tfoot class="desktop-only">
            <tr>
              <th scope="row">Total, {{ data.units.length }} sectores</th>
              <td class="number">{{ hectares(totalArea) }} ha</td>
              <td class="number">{{ hectares(totalUsableArea) }} ha</td>
              <td class="number">{{ data.waterPoints.length }}</td>
            </tr>
          </tfoot>
        </table>
        <p v-else class="hint empty">Todavía no hay sectores. Para empezar, dibujar el primero.</p>
      </section>

      <RouterLink
        class="btn btn-primary mobile-only"
        :to="{
          name: 'new-sector',
          params: { scenarioId: data.scenario.id },
          query: keepSeason(route.query),
        }"
      >
        Dibujar sector
      </RouterLink>

      <AppModal
        v-if="showingOptions"
        title="Opciones del escenario"
        @close="showingOptions = false"
      >
        <div class="options">
          <button type="button" class="btn" @click="renameFromOptions">Editar nombre</button>
          <button
            v-if="!data.scenario.is_main"
            type="button"
            class="btn"
            :disabled="markingMain"
            @click="markMainFromOptions"
          >
            {{ markingMain ? 'Guardando…' : 'Marcar como principal' }}
          </button>
          <p v-if="mainError" class="error" role="alert">{{ mainError }}</p>
        </div>
      </AppModal>

      <AppModal v-if="addingSeason" title="Nueva campaña" @close="addingSeason = false">
        <AddSeason :scenario-id="data.scenario.id" :seasons="seasons" @created="onSeasonCreated">
          <template #actions>
            <button type="button" class="btn" @click="addingSeason = false">Cancelar</button>
          </template>
        </AddSeason>
      </AppModal>

      <AppModal v-if="renaming" title="Nombre del escenario" @close="renaming = false">
        <form class="rename" novalidate @submit.prevent="saveName">
          <div class="field">
            <label for="scenario-new-name">Nombre</label>
            <input id="scenario-new-name" v-model="newName" maxlength="100" autocomplete="off" />
          </div>
          <p v-if="renameError" class="error" role="alert">{{ renameError }}</p>
          <div class="modal-actions">
            <button class="btn btn-primary" :disabled="savingName">Guardar</button>
            <button type="button" class="btn" @click="renaming = false">Cancelar</button>
          </div>
        </form>
      </AppModal>
    </template>
  </div>
</template>

<style scoped>
.main-tag {
  background: var(--color-brand-soft);
  color: var(--color-brand-text);
}

.title-button {
  min-height: 44px;
  padding: 0 8px;
}

.season-bar {
  display: flex;
  align-items: flex-end;
  gap: 8px;
}

.season-bar select {
  min-width: 200px;
}

.season-row {
  display: flex;
  align-items: flex-end;
  gap: 8px;
}

.grow {
  flex: 1;
}

.campaign {
  display: grid;
  gap: 12px;
}

.map-box {
  padding: 0;
  overflow: hidden;
}

.map-box :deep(.units-map) {
  border: 0;
  border-radius: 0;
}

.map-legend {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 20px;
  margin: 0;
  padding: 10px 16px;
  border-top: 1px solid var(--color-border);
  color: var(--color-text-muted);
  font-size: 0.9rem;
  list-style: none;
}

.map-legend li {
  display: flex;
  align-items: center;
  gap: 8px;
}

.map-legend .hint {
  margin-left: auto;
  font-size: 0.9rem;
}

.map-legend i {
  display: inline-block;
  width: 12px;
  height: 12px;
}

.coverage-key {
  background: #90b889;
  border-radius: 2px;
}

.water-key {
  background: #087fbb;
  border-radius: 50%;
}

.section-heading {
  display: flex;
  justify-content: space-between;
  align-items: center;
  flex-wrap: wrap;
  gap: 12px;
}

/* Celular: una fila por sector, que se toca entera */
.sectors {
  padding: 0;
  overflow: hidden;
}

.sectors .section-heading {
  padding: 14px 20px 10px;
}

.sectors h2 {
  display: none;
}

.sector-table thead,
.desktop-cell {
  display: none;
}

.sector-table tbody tr {
  position: relative;
  display: flex;
  align-items: center;
  gap: 12px;
  min-height: 76px;
  padding: 14px 20px;
  border-top: 1px solid var(--color-border);
}

.sector-table td {
  padding: 0;
  border: 0;
}

.sector-table .name {
  flex: 1;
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

.row-link::after {
  content: '';
  position: absolute;
  inset: 0;
}

.sector-table .area {
  font-size: 1.1rem;
  font-weight: 700;
}

.empty {
  padding: 0 20px 16px;
}

.options {
  display: grid;
  gap: 12px;
}

.rename {
  display: grid;
  gap: 14px;
}

.modal-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
}

@media (max-width: 767px) {
  .overview {
    display: contents;
  }

  .hidden-mobile {
    display: none;
  }
}

/* Computadora: mapa y campaña lado a lado, y la tabla de sectores debajo */
@media (min-width: 768px) {
  .overview {
    display: grid;
    grid-template-columns: minmax(0, 2fr) minmax(280px, 1fr);
    grid-template-areas: 'map campaign';
    gap: 24px;
    align-items: stretch;
  }

  .map-box {
    grid-area: map;
  }

  .campaign {
    grid-area: campaign;
    align-content: start;
    gap: 16px;
  }

  .campaign h2 {
    font-size: 1.25rem;
  }

  .sectors {
    padding: 24px;
  }

  .sectors .section-heading {
    padding: 0 0 12px;
  }

  .sectors h2 {
    display: block;
    font-size: 1.25rem;
  }

  .sector-table thead {
    display: table-header-group;
  }

  .sector-table tbody tr {
    display: table-row;
    min-height: 0;
    padding: 0;
  }

  .sector-table td {
    height: 58px;
    padding: 10px;
    border-bottom: 1px solid var(--color-border);
  }

  .sector-table .name {
    display: table-cell;
  }

  .desktop-cell {
    display: table-cell;
  }

  .row-link {
    font-size: 1rem;
    font-weight: 600;
    text-decoration: underline;
  }

  .row-link::after {
    display: none;
  }

  .sector-table .area {
    font-size: 1rem;
    font-weight: 400;
  }

  .sector-table tfoot th,
  .sector-table tfoot td {
    padding: 12px 10px;
    border-top: 1.5px solid var(--color-border-strong);
    color: var(--color-text);
    font-weight: 700;
    text-align: left;
  }

  .sector-table tfoot td {
    text-align: right;
  }
}

/* Pantallas medianas: con el menú lateral no entran dos columnas */
@media (min-width: 768px) and (max-width: 1099px) {
  .overview {
    grid-template-columns: minmax(0, 1fr);
    grid-template-areas:
      'map'
      'campaign';
  }
}
</style>
