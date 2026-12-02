<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import FarmBreadcrumb from '@/components/FarmBreadcrumb.vue'
import PageHeader from '@/components/PageHeader.vue'
import UnitsMap from '@/components/UnitsMap.vue'
import { loadScenarioMap, type ScenarioMap } from '@/api/farm'
import type { Position } from '@/api/productionUnits'
import {
  confirmSharing,
  waterRequest,
  type WaterPoint,
  type WaterPointInput,
} from '@/api/waterPoints'
import { keepSeason, routeId } from '@/utils/farm'

// Una sola pantalla para ubicar una aguada nueva y para editar una existente
const route = useRoute()
const router = useRouter()
const data = ref<ScenarioMap>()
const loading = ref(true)
// La carga falló y se puede reintentar
const error = ref('')
// La dirección trae un escenario, sector o aguada que no existe: reintentar no sirve
const missing = ref('')
const name = ref('')
const refill = ref<number | ''>('')
const shared = ref(false)
// Ubicación marcada o movida en el mapa; null mientras no se toca
const position = ref<Position | null>(null)
const saving = ref(false)
const saveError = ref('')
// La aguada ya se guardó pero falló la confirmación del uso compartido
const savedWithWarning = ref(false)
// Celular: el panel de los datos se pliega para dejar más lugar al mapa
const panelOpen = ref(true)
const removing = ref(false)
let loadVersion = 0

const isNew = computed(() => route.name === 'new-water-point')
const unitId = computed(() => routeId(route.params.unitId))
const unit = computed(() => data.value?.units.find((item) => item.id === unitId.value))
const unitList = computed(() => (unit.value ? [unit.value] : []))
const neighbors = computed(() => (data.value?.units ?? []).filter((item) => item !== unit.value))
const ownPoints = computed<WaterPoint[]>(() =>
  (data.value?.waterPoints ?? []).filter((point) => point.production_unit_id === unitId.value),
)
const point = computed(() =>
  ownPoints.value.find((item) => item.id === routeId(route.params.waterPointId)),
)
const sectorRoute = computed(() => ({
  name: 'sector',
  params: { scenarioId: route.params.scenarioId, unitId: route.params.unitId },
  query: keepSeason(route.query),
}))

async function load() {
  const version = ++loadVersion
  loading.value = true
  error.value = ''
  missing.value = ''
  data.value = undefined
  position.value = null
  saveError.value = ''
  savedWithWarning.value = false
  const scenarioId = routeId(route.params.scenarioId)
  try {
    const loaded = scenarioId === null ? null : await loadScenarioMap(scenarioId)
    if (version !== loadVersion) return
    data.value = loaded ?? undefined
    if (!loaded) missing.value = 'No se encontró el escenario.'
    else if (!unit.value) missing.value = 'No se encontró este sector en el escenario.'
    else if (!isNew.value && !point.value)
      missing.value = 'No se encontró la aguada en este sector.'
    else if (point.value) {
      name.value = point.value.name
      refill.value = point.value.refill_l_day ?? ''
      shared.value = point.value.shared
    } else {
      name.value = `Aguada ${ownPoints.value.length + 1}`
      refill.value = ''
    }
  } catch {
    if (version === loadVersion) error.value = 'No se pudo cargar la aguada. Volver a intentar.'
  } finally {
    if (version === loadVersion) loading.value = false
  }
}

function validate(coordinates: Position | undefined): string {
  if (!coordinates) return 'Falta marcar la ubicación de la aguada en el sector.'
  if (!name.value.trim()) return 'Falta el nombre de la aguada.'
  if (refill.value !== '' && (!Number.isFinite(Number(refill.value)) || Number(refill.value) <= 0))
    return 'Los litros deben ser mayores que cero.'
  return ''
}

async function save() {
  if (!unit.value) return
  const coordinates = position.value ?? point.value?.location.coordinates
  saveError.value = validate(coordinates)
  if (saveError.value || !coordinates) return
  const moved = position.value !== null
  const body: WaterPointInput = {
    // Una aguada nueva o movida se guarda sin compartir: el uso compartido
    // se confirma después con los vecinos de su ubicación
    shared: moved || isNew.value ? false : shared.value,
    name: name.value.trim(),
    location: { type: 'Point', coordinates },
    refill_l_day: refill.value === '' ? null : Number(refill.value),
  }
  saving.value = true
  try {
    const saved = isNew.value
      ? await waterRequest<WaterPoint>(
          `/production-units/${unit.value.id}/water-points`,
          'POST',
          body,
        )
      : await waterRequest<WaterPoint>(`/water-points/${point.value!.id}`, 'PUT', body)
    if (moved) {
      try {
        await confirmSharing(saved)
      } catch {
        saveError.value = 'La aguada se guardó, pero no se pudo confirmar el uso compartido.'
        savedWithWarning.value = true
        return
      }
    }
    await router.push(sectorRoute.value)
  } catch (err) {
    // El punto vuelve a marcarse: lo más común es que haya quedado fuera del sector
    position.value = null
    saveError.value = err instanceof Error ? err.message : 'No se pudo guardar la aguada.'
  } finally {
    saving.value = false
  }
}

async function remove() {
  const current = point.value
  if (!current || !window.confirm(`¿Eliminar la aguada «${current.name}»?`)) return
  removing.value = true
  saveError.value = ''
  try {
    await waterRequest(`/water-points/${current.id}`, 'DELETE')
    await router.push(sectorRoute.value)
  } catch (err) {
    saveError.value = err instanceof Error ? err.message : 'No se pudo eliminar la aguada.'
  } finally {
    removing.value = false
  }
}

watch(() => [route.params.scenarioId, route.params.unitId, route.params.waterPointId], load, {
  immediate: true,
})
</script>

<template>
  <div class="page">
    <PageHeader
      :title="isNew ? 'Nueva aguada' : (point?.name ?? 'Aguada')"
      :subtitle="unit?.name"
      :back="sectorRoute"
      back-label="Volver al sector"
    />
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
        { label: unit?.name ?? 'Sector', to: sectorRoute },
        { label: isNew ? 'Nueva aguada' : (point?.name ?? 'Aguada') },
      ]"
    />
    <p v-if="loading" class="hint" role="status">Cargando…</p>
    <p v-else-if="missing" class="error" role="alert">{{ missing }}</p>
    <div v-else-if="error" class="panel" role="alert">
      <p class="error">{{ error }}</p>
      <button type="button" class="btn" @click="load">Reintentar</button>
    </div>
    <div v-else-if="unit" class="layout" :class="{ 'panel-closed': !panelOpen }">
      <section class="map-box panel" aria-label="Mapa del sector">
        <p class="hint map-hint">
          {{
            isNew ? 'Tocar el mapa dentro del sector.' : 'Arrastrar el punto para mover la aguada.'
          }}
        </p>
        <UnitsMap
          :units="unitList"
          :reference-units="neighbors"
          :draft="null"
          :editing-id="null"
          :water-points="ownPoints"
          :water-mode="isNew"
          :editing-water-id="point?.id ?? null"
          :water-position="position"
          read-only
          @locate="position = $event"
        />
      </section>
      <form class="panel side" novalidate @submit.prevent="save">
        <div class="panel-top mobile-only">
          <strong>{{ isNew ? 'Datos de la aguada' : point?.name }}</strong>
          <button
            type="button"
            class="text-button"
            :aria-expanded="panelOpen"
            aria-controls="water-fields"
            @click="panelOpen = !panelOpen"
          >
            {{ panelOpen ? 'Ocultar' : 'Editar datos' }}
          </button>
        </div>
        <div id="water-fields" class="fields">
          <div class="field-row">
            <div class="field">
              <label for="water-name">Nombre</label>
              <input id="water-name" v-model="name" maxlength="100" autocomplete="off" />
            </div>
            <div class="field">
              <label for="water-refill">Litros por día</label>
              <input
                id="water-refill"
                v-model="refill"
                type="number"
                min="0"
                step="any"
                inputmode="decimal"
                aria-describedby="water-refill-hint"
              />
            </div>
          </div>
          <p id="water-refill-hint" class="hint">Lo que repone, no lo que almacena.</p>
          <label v-if="!isNew" class="check">
            <input v-model="shared" type="checkbox" :disabled="position !== null" />
            <span>Compartida con los sectores vecinos</span>
          </label>
          <p v-if="!isNew && position !== null" class="hint">
            Al moverla, se vuelve a preguntar si se comparte.
          </p>
          <p v-if="saveError" class="error" role="alert">{{ saveError }}</p>
          <div class="actions">
            <RouterLink v-if="savedWithWarning" class="btn btn-primary" :to="sectorRoute">
              Volver al sector
            </RouterLink>
            <template v-else>
              <button
                v-if="!isNew"
                type="button"
                class="btn btn-danger"
                :disabled="saving || removing"
                @click="remove"
              >
                {{ removing ? 'Eliminando…' : 'Eliminar' }}
              </button>
              <button class="btn btn-primary" :disabled="saving || removing">
                {{ saving ? 'Guardando…' : 'Guardar aguada' }}
              </button>
              <RouterLink class="btn desktop-only" :to="sectorRoute">Cancelar</RouterLink>
            </template>
          </div>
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
  position: relative;
  padding: 0;
  overflow: hidden;
}

.map-box :deep(.units-map) {
  border: 0;
  border-radius: 0;
}

.map-hint {
  padding: 10px 16px;
  border-bottom: 1px solid var(--color-border);
}

.side {
  display: grid;
  gap: 12px;
}

.panel-top {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
}

.panel-top .text-button {
  min-height: 44px;
}

.fields {
  display: grid;
  gap: 12px;
}

.field-row {
  display: grid;
  grid-template-columns: minmax(0, 1.4fr) minmax(0, 1fr);
  gap: 12px;
}

.actions {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
}

.actions .btn-primary {
  flex: 1;
}

/* Celular: el mapa toma el lugar que deja el panel de abajo */
@media (max-width: 767px) {
  .map-box :deep(.units-map) {
    height: calc(100dvh - var(--header-height) - var(--nav-height) - 340px);
    min-height: 260px;
  }

  .panel-closed .map-box :deep(.units-map) {
    height: calc(100dvh - var(--header-height) - var(--nav-height) - 160px);
  }

  .panel-closed .fields {
    display: none;
  }
}

/* Computadora: el mapa a la izquierda y los datos a la derecha */
@media (min-width: 768px) {
  .layout {
    display: grid;
    grid-template-columns: minmax(0, 2fr) minmax(280px, 1fr);
    gap: 24px;
    align-items: start;
  }

  .field-row {
    grid-template-columns: minmax(0, 1fr);
  }

  .side {
    padding: 24px;
  }

  .actions .btn-primary {
    flex: none;
  }
}

/* Pantallas medianas: con el menú lateral no entran dos columnas */
@media (min-width: 768px) and (max-width: 1099px) {
  .layout {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
