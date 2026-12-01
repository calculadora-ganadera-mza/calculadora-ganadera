<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import AppModal from '@/components/AppModal.vue'
import FarmBreadcrumb from '@/components/FarmBreadcrumb.vue'
import HerdForm from '@/components/HerdForm.vue'
import PageHeader from '@/components/PageHeader.vue'
import UnitsMap from '@/components/UnitsMap.vue'
import { loadScenarioMap, type ScenarioMap } from '@/api/farm'
import {
  ApiError,
  deleteProductionUnit,
  updateProductionUnit,
  type PolygonGeoJSON,
} from '@/api/productionUnits'
import { listSeasons, type Season } from '@/api/scenarios'
import type { WaterPoint } from '@/api/waterPoints'
import { hectares, keepSeason, routeId } from '@/utils/farm'
import { pickSeason, seasonName } from '@/utils/season'

const route = useRoute()
const router = useRouter()
const data = ref<ScenarioMap>()
const season = ref<Season>()
const loading = ref(true)
// La carga falló y se puede reintentar
const error = ref('')
// La dirección trae un escenario o un sector que no existe: reintentar no sirve
const missing = ref('')
const actionError = ref('')
const saving = ref(false)
const mapRef = ref<InstanceType<typeof UnitsMap>>()
// Parte del sector que se ve. En la computadora las aguadas van con el resumen.
const tab = ref<'summary' | 'water' | 'herd'>('summary')
// Celular: ventana con las opciones del sector
const showingOptions = ref(false)
let loadVersion = 0

const unitId = computed(() => routeId(route.params.unitId))
const unit = computed(() => data.value?.units.find((item) => item.id === unitId.value))
// El mapa recibe siempre la misma lista para no redibujarse en cada cambio de la pantalla
const unitList = computed(() => (unit.value ? [unit.value] : []))
const neighbors = computed(() => (data.value?.units ?? []).filter((item) => item !== unit.value))
const ownPoints = computed<WaterPoint[]>(() =>
  (data.value?.waterPoints ?? []).filter((point) => point.production_unit_id === unitId.value),
)
// Aguadas de otros sectores que el servidor comparte con este
const sharedPoints = computed(() =>
  (data.value?.waterPoints ?? []).filter(
    (point) =>
      point.production_unit_id !== unitId.value &&
      point.shared &&
      unitId.value !== null &&
      point.neighbor_unit_ids.includes(unitId.value),
  ),
)
// Sin aguadas propias ni compartidas no hay superficie aprovechable
const withoutWater = computed(() => ownPoints.value.length + sharedPoints.value.length === 0)
const usablePercent = computed(() =>
  unit.value && unit.value.area_ha > 0
    ? Math.round((unit.value.usable_area_ha / unit.value.area_ha) * 100)
    : 0,
)
const refillTotal = computed(() =>
  ownPoints.value.reduce((total, point) => total + (point.refill_l_day ?? 0), 0),
)
// Aviso de la tarjeta de reposición; vacío si todas las aguadas tienen los litros
const refillWarning = computed(() => {
  const total = ownPoints.value.length
  const missingRefill = ownPoints.value.filter((point) => point.refill_l_day === null).length
  if (!total) return 'El sector no tiene aguadas.'
  if (!missingRefill) return ''
  if (total === 1) return 'Falta cargar los litros de la aguada.'
  if (missingRefill === total) return `Falta cargar los litros de las ${total} aguadas.`
  return `Falta cargar los litros de ${missingRefill} de las ${total} aguadas.`
})

// Con refresh no se vuelve a mostrar "Cargando" para no rearmar el mapa
async function load(refresh = false) {
  const version = ++loadVersion
  if (!refresh) {
    loading.value = true
    data.value = undefined
  }
  error.value = ''
  missing.value = ''
  const scenarioId = routeId(route.params.scenarioId)
  try {
    const loaded = scenarioId === null ? null : await loadScenarioMap(scenarioId)
    const seasons = loaded ? await listSeasons(loaded.scenario.id) : []
    if (version !== loadVersion) return
    if (!loaded) missing.value = 'No se encontró el escenario.'
    else if (!loaded.units.some((item) => item.id === unitId.value))
      missing.value = 'No se encontró este sector en el escenario.'
    data.value = loaded ?? undefined
    season.value = pickSeason(seasons, route.query.season)
  } catch {
    if (version === loadVersion) error.value = 'No se pudo cargar el sector. Volver a intentar.'
  } finally {
    if (version === loadVersion) loading.value = false
  }
}

// Cambiar el nombre
const renaming = ref(false)
const newName = ref('')
const renameError = ref('')

function removeFromOptions() {
  showingOptions.value = false
  void removeUnit()
}

function openRenameFromOptions() {
  showingOptions.value = false
  openRename()
}

function openRename() {
  newName.value = unit.value?.name ?? ''
  renameError.value = ''
  renaming.value = true
}

async function saveName() {
  const current = unit.value
  const trimmed = newName.value.trim()
  if (!current) return
  if (!trimmed) {
    renameError.value = 'Falta el nombre del sector.'
    return
  }
  saving.value = true
  renameError.value = ''
  try {
    await updateProductionUnit(current.id, { name: trimmed, polygon: current.polygon })
    renaming.value = false
    await load(true)
  } catch (err) {
    renameError.value = err instanceof ApiError ? err.message : 'No se pudo cambiar el nombre.'
  } finally {
    saving.value = false
  }
}

// Editar el contorno: el resto de la pantalla queda bloqueado
const editingShape = ref(false)
const reshaped = ref<PolygonGeoJSON | null>(null)

function startShape() {
  showingOptions.value = false
  tab.value = 'summary'
  reshaped.value = null
  actionError.value = ''
  editingShape.value = true
}

function cancelShape() {
  reshaped.value = null
  editingShape.value = false
}

async function saveShape() {
  const current = unit.value
  if (!current || !reshaped.value) {
    cancelShape()
    return
  }
  saving.value = true
  actionError.value = ''
  try {
    await updateProductionUnit(current.id, { name: current.name, polygon: reshaped.value })
    // La superficie y el alcance de las aguadas cambian con el contorno
    await load(true)
    cancelShape()
    // El contorno nuevo puede quedar fuera de la vista: el mapa se vuelve a encuadrar
    await nextTick()
    mapRef.value?.fitUnits?.()
  } catch (err) {
    actionError.value = err instanceof ApiError ? err.message : 'No se pudo guardar el contorno.'
  } finally {
    saving.value = false
  }
}

async function removeUnit() {
  const current = unit.value
  if (!current || !data.value) return
  const question = `¿Eliminar el sector «${current.name}»? También se borran sus aguadas y rodeos. Los sectores vecinos perderán las aguadas compartidas.`
  if (!window.confirm(question)) return
  actionError.value = ''
  try {
    await deleteProductionUnit(current.id)
    await router.push({
      name: 'scenario',
      params: { scenarioId: data.value.scenario.id },
      query: keepSeason(route.query),
    })
  } catch (err) {
    actionError.value = err instanceof ApiError ? err.message : 'No se pudo eliminar el sector.'
  }
}

watch(
  () => [route.params.scenarioId, route.params.unitId, route.query.season],
  () => {
    cancelShape()
    void load()
  },
  { immediate: true },
)
</script>

<template>
  <div class="page">
    <PageHeader
      :title="unit?.name ?? 'Sector'"
      :back="{
        name: 'scenario',
        params: { scenarioId: route.params.scenarioId },
        query: keepSeason(route.query),
      }"
      back-label="Volver al escenario"
      :class="{ locked: editingShape }"
      :inert="editingShape || undefined"
    >
      <template v-if="season" #subtitle>
        Campaña {{ seasonName(season.start_date, season.end_date)
        }}<span v-if="season.is_current" class="desktop-only">&nbsp;(actual)</span
        ><span class="desktop-only"
          >.
          <RouterLink
            v-if="data"
            :to="{
              name: 'scenario',
              params: { scenarioId: data.scenario.id },
              query: keepSeason(route.query),
            }"
            >Cambiar de campaña</RouterLink
          ></span
        >
      </template>
      <template v-if="unit" #title-extra>
        <button type="button" class="text-button desktop-only title-button" @click="openRename">
          Editar nombre
        </button>
      </template>
      <template v-if="data && unit" #actions>
        <button type="button" class="btn mobile-only" @click="showingOptions = true">
          Opciones
        </button>
        <button type="button" class="btn desktop-only" @click="startShape">Editar contorno</button>
        <RouterLink
          v-if="season"
          class="btn btn-primary desktop-only"
          :to="{
            name: 'carrying-capacity',
            query: { scenario: data.scenario.id, unit: unit.id, season: season.id },
          }"
        >
          Calcular receptividad
        </RouterLink>
      </template>
    </PageHeader>
    <FarmBreadcrumb
      class="desktop-only"
      :class="{ locked: editingShape }"
      :inert="editingShape || undefined"
      :steps="[
        {
          label: data?.scenario.name ?? 'Escenario',
          to: {
            name: 'scenario',
            params: { scenarioId: route.params.scenarioId },
            query: keepSeason(route.query),
          },
        },
        { label: unit?.name ?? 'Sector' },
      ]"
    />
    <p v-if="loading" class="hint" role="status">Cargando sector…</p>
    <p v-else-if="missing" class="error" role="alert">{{ missing }}</p>
    <div v-else-if="error" class="panel" role="alert">
      <p class="error">{{ error }}</p>
      <button type="button" class="btn" @click="load()">Reintentar</button>
    </div>
    <template v-else-if="data && unit">
      <div
        class="tabs"
        role="tablist"
        aria-label="Partes del sector"
        :class="{ locked: editingShape }"
        :inert="editingShape || undefined"
      >
        <button
          type="button"
          role="tab"
          :aria-selected="tab !== 'herd'"
          class="desktop-tab"
          @click="tab = 'summary'"
        >
          Resumen
        </button>
        <button
          type="button"
          role="tab"
          :aria-selected="tab === 'summary'"
          class="mobile-tab"
          @click="tab = 'summary'"
        >
          Resumen
        </button>
        <button
          type="button"
          role="tab"
          :aria-selected="tab === 'water'"
          class="mobile-tab"
          @click="tab = 'water'"
        >
          Aguadas
        </button>
        <button type="button" role="tab" :aria-selected="tab === 'herd'" @click="tab = 'herd'">
          Rodeo
        </button>
      </div>

      <dl
        class="panel stats"
        :class="{
          'on-mobile': tab === 'summary',
          'on-desktop': tab !== 'herd',
          locked: editingShape,
        }"
        :inert="editingShape || undefined"
      >
        <div>
          <dt>Superficie total</dt>
          <dd>{{ hectares(unit.area_ha) }} <span class="unit">ha</span></dd>
        </div>
        <div>
          <dt>Superficie aprovechable</dt>
          <dd>
            {{ hectares(unit.usable_area_ha) }} <span class="unit">ha</span>
            <span v-if="!withoutWater" class="unit mobile-only"
              >, {{ usablePercent }} % del total</span
            >
          </dd>
          <p v-if="withoutWater" class="hint">
            Sin aguadas.
            <RouterLink
              :to="{
                name: 'new-water-point',
                params: { scenarioId: data.scenario.id, unitId: unit.id },
                query: keepSeason(route.query),
              }"
            >
              Ubicar aguada
            </RouterLink>
          </p>
          <p v-else class="hint desktop-only">{{ usablePercent }} % del total</p>
        </div>
        <div>
          <dt>Agua que reponen las aguadas</dt>
          <dd>{{ refillTotal.toLocaleString('es-AR') }} <span class="unit">L por día</span></dd>
          <p v-if="refillWarning" class="warning">{{ refillWarning }}</p>
          <p v-else class="hint desktop-only">
            {{ ownPoints.length === 1 ? '1 aguada' : `Entre ${ownPoints.length} aguadas` }}
          </p>
        </div>
      </dl>

      <div class="summary-grid" :class="{ 'on-desktop': tab !== 'herd' }">
        <section
          class="map-box panel"
          :class="{ editing: editingShape, 'on-mobile': tab === 'summary' }"
          aria-label="Mapa del sector"
        >
          <div v-if="editingShape" class="shape-bar">
            <p>Arrastrar las esquinas. Tocar un borde agrega una esquina.</p>
            <button type="button" class="btn btn-primary" :disabled="saving" @click="saveShape">
              {{ saving ? 'Guardando…' : 'Guardar contorno' }}
            </button>
            <button type="button" class="btn" :disabled="saving" @click="cancelShape">
              Cancelar
            </button>
          </div>
          <UnitsMap
            ref="mapRef"
            :units="unitList"
            :reference-units="neighbors"
            :draft="null"
            :editing-id="editingShape ? unit.id : null"
            :water-points="ownPoints"
            :shared-water-points="sharedPoints"
            read-only
            @reshape="reshaped = $event"
          />
          <ul
            v-if="ownPoints.length || unit.usable_area_ha > 0 || neighbors.length"
            class="map-legend"
          >
            <!-- Las compartidas se dibujan distinto: la leyenda muestra solo las propias -->
            <li v-if="ownPoints.length"><i class="water-key"></i>Aguada</li>
            <li v-if="unit.usable_area_ha > 0">
              <i class="coverage-key"></i>Superficie aprovechable
            </li>
            <li v-if="neighbors.length"><i class="neighbor-key"></i>Sector vecino</li>
          </ul>
        </section>

        <section
          class="panel water"
          :class="{ 'on-mobile': tab === 'water', locked: editingShape }"
          :inert="editingShape || undefined"
          aria-labelledby="water-heading"
        >
          <div class="section-heading">
            <h2 id="water-heading">Aguadas</h2>
            <RouterLink
              class="btn desktop-only"
              :to="{
                name: 'new-water-point',
                params: { scenarioId: data.scenario.id, unitId: unit.id },
                query: keepSeason(route.query),
              }"
            >
              Ubicar aguada
            </RouterLink>
          </div>
          <table v-if="ownPoints.length" class="data-table water-table">
            <thead>
              <tr>
                <th scope="col">Aguada</th>
                <th scope="col" class="number">Repone por día</th>
                <th scope="col">Tipo</th>
                <th scope="col"><span class="visually-hidden">Acciones</span></th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="point in ownPoints" :key="point.id">
                <td class="name">
                  <RouterLink
                    class="row-link"
                    :to="{
                      name: 'water-point',
                      params: {
                        scenarioId: data.scenario.id,
                        unitId: unit.id,
                        waterPointId: point.id,
                      },
                      query: keepSeason(route.query),
                    }"
                  >
                    {{ point.name }}
                  </RouterLink>
                  <span class="hint mobile-only">
                    {{
                      point.refill_l_day === null
                        ? 'Faltan los litros'
                        : `Repone ${point.refill_l_day.toLocaleString('es-AR')} L por día`
                    }}
                  </span>
                  <span v-if="point.shared" class="hint mobile-only">Compartida con un vecino</span>
                  <span v-if="point.shared && !point.neighbor_unit_ids.length" class="warning">
                    Ya no está en el límite con otro sector y no se comparte.
                  </span>
                </td>
                <td class="number desktop-cell">
                  {{
                    point.refill_l_day === null
                      ? 'Sin cargar'
                      : `${point.refill_l_day.toLocaleString('es-AR')} L`
                  }}
                </td>
                <td class="desktop-cell">{{ point.shared ? 'Compartida' : 'Propia' }}</td>
                <td class="desktop-cell row-actions">
                  <RouterLink
                    class="btn"
                    :to="{
                      name: 'water-point',
                      params: {
                        scenarioId: data.scenario.id,
                        unitId: unit.id,
                        waterPointId: point.id,
                      },
                      query: keepSeason(route.query),
                    }"
                  >
                    Abrir<span class="visually-hidden"> {{ point.name }}</span>
                  </RouterLink>
                </td>
              </tr>
            </tbody>
          </table>
          <p v-else class="hint empty">Este sector no tiene aguadas.</p>
        </section>
        <RouterLink
          class="btn mobile-only add-water"
          :class="{ 'on-mobile': tab === 'water' }"
          :to="{
            name: 'new-water-point',
            params: { scenarioId: data.scenario.id, unitId: unit.id },
            query: keepSeason(route.query),
          }"
        >
          Ubicar aguada
        </RouterLink>
      </div>
      <p v-if="actionError" class="error" role="alert">{{ actionError }}</p>

      <section
        class="panel herd-panel"
        :class="{ shown: tab === 'herd' }"
        :aria-label="
          season ? `Rodeo de la campaña ${seasonName(season.start_date, season.end_date)}` : 'Rodeo'
        "
      >
        <HerdForm v-if="season" :key="season.id" :season="season" :unit-id="unit.id" />
        <p v-else class="hint">El escenario no tiene una campaña para cargar el rodeo.</p>
      </section>

      <div
        class="danger-zone desktop-only"
        :class="{ locked: editingShape }"
        :inert="editingShape || undefined"
      >
        <button type="button" class="btn" @click="removeUnit">Eliminar sector</button>
      </div>

      <!-- Celular: el cálculo queda siempre a mano, arriba de la barra -->
      <div v-if="season && !editingShape" class="calculate-bar mobile-only">
        <RouterLink
          class="btn btn-primary"
          :to="{
            name: 'carrying-capacity',
            query: { scenario: data.scenario.id, unit: unit.id, season: season.id },
          }"
        >
          Calcular receptividad
        </RouterLink>
      </div>

      <AppModal v-if="showingOptions" title="Opciones del sector" @close="showingOptions = false">
        <div class="options">
          <button type="button" class="btn" @click="openRenameFromOptions">Editar nombre</button>
          <button type="button" class="btn" @click="startShape">Editar contorno</button>
          <RouterLink
            :to="{
              name: 'scenario',
              params: { scenarioId: data.scenario.id },
              query: keepSeason(route.query),
            }"
            class="btn"
            >Cambiar de campaña</RouterLink
          >
          <button type="button" class="btn btn-danger" @click="removeFromOptions">
            Eliminar sector
          </button>
        </div>
      </AppModal>

      <AppModal v-if="renaming" title="Nombre del sector" @close="renaming = false">
        <form class="rename" novalidate @submit.prevent="saveName">
          <div class="field">
            <label for="unit-new-name">Nombre</label>
            <input id="unit-new-name" v-model="newName" maxlength="100" autocomplete="off" />
          </div>
          <p v-if="renameError" class="error" role="alert">{{ renameError }}</p>
          <div class="actions">
            <button class="btn btn-primary" :disabled="saving">Guardar</button>
            <button type="button" class="btn" @click="renaming = false">Cancelar</button>
          </div>
        </form>
      </AppModal>
    </template>
  </div>
</template>

<style scoped>
.title-button {
  min-height: 44px;
  padding: 0 8px;
}

.locked {
  opacity: 0.5;
}

/* Pestañas: en el celular, Resumen, Aguadas y Rodeo; en la computadora las
   aguadas van con el resumen */
.tabs {
  margin: 0 -16px;
}

.desktop-tab {
  display: none;
}

.stats {
  display: grid;
  margin: 0;
}

.stats > div {
  display: grid;
  gap: 2px;
  padding: 12px 0;
  border-top: 1px solid var(--color-border);
}

.stats > div:first-child {
  border-top: 0;
  padding-top: 0;
}

.stats > div:last-child {
  padding-bottom: 0;
}

.stats dt {
  color: var(--color-text-muted);
}

.stats dd {
  margin: 0;
  font-size: 1.6rem;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}

.stats .unit {
  font-size: 1rem;
}

.warning {
  color: var(--color-warning);
}

.summary-grid {
  display: contents;
}

.map-box {
  padding: 0;
  overflow: hidden;
}

.map-box.editing {
  border: 2px solid var(--color-primary);
}

.map-box :deep(.units-map) {
  border: 0;
  border-radius: 0;
}

.shape-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
  padding: 12px 16px;
}

.shape-bar p {
  flex: 1 1 100%;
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

.map-legend i {
  display: inline-block;
  width: 12px;
  height: 12px;
}

.water-key {
  background: #087fbb;
  border-radius: 50%;
}

.coverage-key {
  background: #90b889;
  border-radius: 2px;
}

.neighbor-key {
  border: 1px dashed #376a32;
}

.section-heading {
  display: flex;
  justify-content: space-between;
  align-items: center;
  flex-wrap: wrap;
  gap: 12px;
}

/* Aguadas en el celular: una fila por aguada, que abre su pantalla */
.water {
  padding: 0;
  overflow: hidden;
}

.water .section-heading {
  display: none;
}

.water-table thead,
.desktop-cell {
  display: none;
}

.water-table tbody tr {
  position: relative;
  display: flex;
  align-items: center;
  min-height: 76px;
  padding: 14px 20px;
  border-top: 1px solid var(--color-border);
}

.water-table tbody tr:first-child {
  border-top: 0;
}

.water-table td {
  padding: 0;
  border: 0;
}

.water-table .name {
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

.empty {
  padding: 16px 20px;
}

.herd-panel {
  display: none;
}

.herd-panel.shown {
  display: block;
}

.calculate-bar {
  position: sticky;
  margin-top: auto !important;
  bottom: calc(var(--nav-height) + env(safe-area-inset-bottom));
  z-index: 800;
  margin: 0 -16px;
  padding: 12px 16px;
  border-top: 1px solid var(--color-border);
  background: var(--color-background);
}

.calculate-bar .btn {
  width: 100%;
}

.options {
  display: grid;
  gap: 12px;
}

.rename {
  display: grid;
  gap: 14px;
}

.actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
}

@media (max-width: 767px) {
  .stats:not(.on-mobile),
  .map-box:not(.on-mobile),
  .water:not(.on-mobile),
  .add-water:not(.on-mobile) {
    display: none;
  }
}

/* Computadora: dos pestañas; en Resumen, los datos arriba y el mapa al lado
   de las aguadas */
@media (min-width: 768px) {
  .tabs {
    margin: 0;
    border-bottom: 1px solid var(--color-border);
    background: none;
  }

  .tabs button {
    flex: none;
    padding: 0 18px;
  }

  .mobile-tab {
    display: none;
  }

  .desktop-tab {
    display: inline-flex;
    align-items: center;
  }

  .stats:not(.on-desktop),
  .summary-grid:not(.on-desktop) {
    display: none;
  }

  .stats {
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 24px;
  }

  .stats > div,
  .stats > div:first-child,
  .stats > div:last-child {
    padding: 0;
    border-top: 0;
  }

  .summary-grid {
    display: grid;
    grid-template-columns: minmax(0, 1.2fr) minmax(0, 1fr);
    gap: 24px;
    align-items: start;
  }

  .water {
    padding: 24px;
  }

  .water .section-heading {
    display: flex;
    padding-bottom: 12px;
  }

  .water h2 {
    font-size: 1.25rem;
  }

  .water-table thead {
    display: table-header-group;
  }

  .water-table tbody tr {
    display: table-row;
    min-height: 0;
    padding: 0;
  }

  .water-table td {
    height: 58px;
    padding: 10px;
    border-bottom: 1px solid var(--color-border);
  }

  .water-table .name {
    display: table-cell;
  }

  .desktop-cell {
    display: table-cell;
  }

  .row-link {
    font-size: 1rem;
    font-weight: 600;
  }

  .row-link::after {
    display: none;
  }

  .row-actions {
    text-align: right;
  }

  .row-actions .btn {
    min-height: 44px;
  }

  .danger-zone {
    display: flex;
    justify-content: flex-end;
  }
}

/* Pantallas medianas: con el menú lateral no entran dos columnas */
@media (min-width: 768px) and (max-width: 1099px) {
  .summary-grid {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
