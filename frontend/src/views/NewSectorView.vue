<script setup lang="ts">
import { nextTick, ref, watch } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import FarmBreadcrumb from '@/components/FarmBreadcrumb.vue'
import PageHeader from '@/components/PageHeader.vue'
import UnitsMap from '@/components/UnitsMap.vue'
import { loadScenarioMap, type ScenarioMap } from '@/api/farm'
import {
  ApiError,
  createProductionUnit,
  type PolygonGeoJSON,
  type ProductionUnit,
} from '@/api/productionUnits'
import { keepSeason, routeId } from '@/utils/farm'

// El sector nuevo todavía no existe: el mapa solo muestra los vecinos
const NO_UNITS: ProductionUnit[] = []
const route = useRoute()
const router = useRouter()
const data = ref<ScenarioMap>()
const loading = ref(true)
// La carga falló y se puede reintentar
const error = ref('')
// La dirección trae un escenario que no existe: reintentar no sirve
const missing = ref('')
// Contorno dibujado que todavía no se guardó
const draft = ref<PolygonGeoJSON | null>(null)
const name = ref('')
const saving = ref(false)
const saveError = ref('')
let loadVersion = 0

async function load() {
  const version = ++loadVersion
  loading.value = true
  error.value = ''
  missing.value = ''
  data.value = undefined
  const scenarioId = routeId(route.params.scenarioId)
  try {
    const loaded = scenarioId === null ? null : await loadScenarioMap(scenarioId)
    if (version !== loadVersion) return
    if (!loaded) missing.value = 'No se encontró el escenario.'
    else data.value = loaded
  } catch {
    if (version === loadVersion) error.value = 'No se pudo cargar el escenario. Volver a intentar.'
  } finally {
    if (version === loadVersion) loading.value = false
  }
}

const nameInput = ref<HTMLInputElement>()
const firstStep = ref<HTMLHeadingElement>()
// Lo que anuncia el lector de pantalla al cerrar el contorno o al borrarlo
const drawStatus = ref('')

// Primer «Sector N» que no tenga ya otro sector del escenario
function proposedName(): string {
  const taken = new Set((data.value?.units ?? []).map((unit) => unit.name.trim().toLowerCase()))
  let number = (data.value?.units.length ?? 0) + 1
  while (taken.has(`sector ${number}`)) number += 1
  return `Sector ${number}`
}

// Paso 2: con el contorno cerrado se pide el nombre, con uno propuesto
async function onDraw(polygon: PolygonGeoJSON) {
  draft.value = polygon
  saveError.value = ''
  if (!name.value.trim()) name.value = proposedName()
  drawStatus.value = 'El contorno quedó cerrado. Falta el nombre del sector.'
  await nextTick()
  nameInput.value?.focus()
}

async function drawAgain() {
  draft.value = null
  saveError.value = ''
  drawStatus.value = 'Se borró el contorno. Hay que dibujarlo de nuevo.'
  await nextTick()
  firstStep.value?.focus()
}

async function save() {
  if (!data.value) return
  const trimmed = name.value.trim()
  if (!draft.value) {
    saveError.value = 'Falta dibujar el contorno del sector en el mapa.'
    return
  }
  if (!trimmed) {
    saveError.value = 'Falta el nombre del sector.'
    return
  }
  saving.value = true
  saveError.value = ''
  try {
    const scenarioId = data.value.scenario.id
    const unit = await createProductionUnit(scenarioId, { name: trimmed, polygon: draft.value })
    await router.push({
      name: 'sector',
      params: { scenarioId, unitId: unit.id },
      query: keepSeason(route.query),
    })
  } catch (err) {
    saveError.value = err instanceof ApiError ? err.message : 'No se pudo guardar el sector.'
  } finally {
    saving.value = false
  }
}

watch(() => route.params.scenarioId, load, { immediate: true })
</script>

<template>
  <div class="page">
    <PageHeader
      title="Nuevo sector"
      :back="{
        name: 'scenario',
        params: { scenarioId: route.params.scenarioId },
        query: keepSeason(route.query),
      }"
      back-label="Cancelar y volver al escenario"
    >
      <template #subtitle>
        <span class="mobile-only">{{
          draft ? 'Paso 2 de 2: nombre' : 'Paso 1 de 2: dibujar el contorno'
        }}</span>
      </template>
    </PageHeader>
    <FarmBreadcrumb
      class="desktop-only"
      :steps="[
        {
          label: data?.scenario.name ?? 'Escenario',
          to: {
            name: 'scenario',
            params: { scenarioId: route.params.scenarioId },
            query: keepSeason(route.query),
          },
        },
        { label: 'Nuevo sector' },
      ]"
    />
    <p v-if="loading" class="hint" role="status">Cargando escenario…</p>
    <p v-else-if="missing" class="error" role="alert">{{ missing }}</p>
    <div v-else-if="error" class="panel" role="alert">
      <p class="error">{{ error }}</p>
      <button type="button" class="btn" @click="load">Reintentar</button>
    </div>
    <div v-else-if="data" class="layout">
      <section class="map-box panel" aria-label="Mapa">
        <UnitsMap
          :units="NO_UNITS"
          :reference-units="data.units"
          :draft="draft"
          :editing-id="null"
          @draw="onDraw"
        />
      </section>
      <form class="panel side" novalidate @submit.prevent="save">
        <ol class="steps">
          <li :aria-current="draft ? undefined : 'step'" :class="{ done: draft }">
            <span class="step-number" aria-hidden="true">1</span>
            <div class="step-body">
              <h2 ref="firstStep" tabindex="-1">Dibujar el contorno</h2>
              <p v-if="!draft" class="hint">
                Tocar el ícono del polígono y después cada esquina. Para cerrar, tocar la primera.
              </p>
              <p v-else class="hint">El contorno quedó cerrado.</p>
            </div>
          </li>
          <li :aria-current="draft ? 'step' : undefined">
            <span class="step-number" aria-hidden="true">2</span>
            <div class="step-body">
              <h2>Nombre</h2>
              <p v-if="!draft" class="hint">El nombre se pide al terminar.</p>
              <template v-else>
                <div class="field">
                  <label for="unit-name">Nombre del sector</label>
                  <input
                    id="unit-name"
                    ref="nameInput"
                    v-model="name"
                    maxlength="100"
                    autocomplete="off"
                  />
                </div>
              </template>
            </div>
          </li>
        </ol>
        <p class="visually-hidden" role="status">{{ drawStatus }}</p>
        <p v-if="saveError" class="error" role="alert">{{ saveError }}</p>
        <div class="actions">
          <button class="btn btn-primary" :disabled="saving">
            {{ saving ? 'Guardando…' : 'Guardar sector' }}
          </button>
          <button v-if="draft" type="button" class="text-button" @click="drawAgain">
            Volver a dibujar
          </button>
          <RouterLink
            class="text-button desktop-only"
            :to="{
              name: 'scenario',
              params: { scenarioId: data.scenario.id },
              query: keepSeason(route.query),
            }"
          >
            Cancelar
          </RouterLink>
        </div>
      </form>
    </div>
  </div>
</template>

<style scoped>
.layout {
  display: flex;
  flex-direction: column;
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

.side {
  display: grid;
  gap: 16px;
}

.steps {
  display: grid;
  gap: 16px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.steps li {
  display: flex;
  gap: 14px;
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
  color: var(--color-text-muted);
  font-weight: 700;
}

[aria-current='step'] .step-number {
  border-color: var(--color-brand);
  background: var(--color-brand);
  color: var(--color-on-brand);
}

.done .step-number {
  border-color: var(--color-success);
  color: var(--color-success);
}

.step-body {
  flex: 1;
  display: grid;
  gap: 6px;
  min-width: 0;
}

.step-body h2 {
  font-size: 1.1rem;
}

.actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px 16px;
}

.actions .text-button {
  display: inline-flex;
  align-items: center;
  min-height: 44px;
}

/* Celular: el mapa primero; los pasos, debajo */
@media (max-width: 767px) {
  .actions .btn-primary {
    width: 100%;
  }
}

/* Computadora: el mapa a la izquierda y los pasos a la derecha */
@media (min-width: 768px) {
  .layout {
    display: grid;
    grid-template-columns: minmax(0, 2fr) minmax(300px, 1fr);
    gap: 24px;
    align-items: start;
  }

  .side {
    padding: 24px;
  }
}

/* Pantallas medianas: con el menú lateral no entran dos columnas */
@media (min-width: 768px) and (max-width: 1099px) {
  .layout {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
