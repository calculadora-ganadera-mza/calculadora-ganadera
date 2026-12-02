<script setup lang="ts">
import { nextTick, ref } from 'vue'
import { RouterLink, useRouter, type RouteLocationRaw } from 'vue-router'
import { ApiError } from '@/api/errors'
import { updateSeasonRainfall } from '@/api/seasons'
import type { Season } from '@/api/scenarios'
import { upToOneDecimal } from '@/utils/format'

const props = defineProps<{
  seasonId: number
  rainfallMm: number | null
  // Si se llegó desde la calculadora: el sector que espera la lluvia y a dónde
  // se vuelve al guardar o sin guardar
  calculator?: { unitName: string; afterSave: RouteLocationRaw; back: RouteLocationRaw }
}>()
const emit = defineEmits<{ saved: [season: Season] }>()

const rainfall = ref<number | ''>(props.rainfallMm ?? '')
const saving = ref(false)
const error = ref('')
const saved = ref(false)
const router = useRouter()
// Celular: con la lluvia ya cargada se muestra solo el valor, y el campo
// aparece al tocar «Editar»
const editing = ref(false)
const input = ref<HTMLInputElement>()
const editButton = ref<HTMLButtonElement>()

// Al abrir el campo, el foco va a él; al cerrarlo, vuelve a «Editar»
async function startEditing() {
  editing.value = true
  saved.value = false
  await nextTick()
  input.value?.focus()
}

async function stopEditing() {
  editing.value = false
  await nextTick()
  editButton.value?.focus()
}

function cancel() {
  rainfall.value = props.rainfallMm ?? ''
  error.value = ''
  void stopEditing()
}

async function save() {
  saved.value = false
  error.value = ''
  if (rainfall.value !== '' && rainfall.value < 0) {
    error.value = 'La lluvia no puede ser negativa.'
    return
  }
  // La calculadora necesita una lluvia mayor que 0: volver sin ella no sirve
  if (props.calculator && (rainfall.value === '' || rainfall.value <= 0)) {
    error.value = 'Para calcular, la lluvia tiene que ser mayor que 0.'
    return
  }
  saving.value = true
  try {
    const season = await updateSeasonRainfall(
      props.seasonId,
      rainfall.value === '' ? null : rainfall.value,
    )
    emit('saved', season)
    if (props.calculator) {
      await router.push(props.calculator.afterSave)
      return
    }
    saved.value = true
    if (editing.value) await stopEditing()
  } catch (err) {
    error.value =
      err instanceof ApiError ? err.message : 'No se pudo guardar la lluvia. Volver a intentar.'
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <div class="season-rainfall">
    <div v-if="rainfallMm !== null && !calculator && !editing" class="summary mobile-only">
      <p>
        <span class="hint">Lluvia de la campaña anterior</span>
        <strong>{{ upToOneDecimal.format(rainfallMm) }} mm</strong>
      </p>
      <button ref="editButton" type="button" class="text-button" @click="startEditing">
        Editar
      </button>
    </div>
    <form
      class="rainfall"
      :class="{ collapsed: rainfallMm !== null && !calculator && !editing }"
      novalidate
      @submit.prevent="save"
    >
      <div v-if="calculator" class="notice" role="status">
        <p>
          <strong
            >Falta la lluvia para calcular la receptividad de {{ calculator.unitName }}.</strong
          >
          Al guardarla, se vuelve a la calculadora.
        </p>
      </div>
      <label :for="`rainfall-${seasonId}`">Lluvia de la campaña anterior</label>
      <span :id="`rainfall-hint-${seasonId}`" class="hint">De julio a junio, en mm.</span>
      <div class="row">
        <input
          :id="`rainfall-${seasonId}`"
          ref="input"
          v-model.number="rainfall"
          type="number"
          min="0"
          step="1"
          inputmode="numeric"
          :aria-describedby="`rainfall-hint-${seasonId}`"
        />
        <button v-if="!calculator" class="btn" type="submit" :disabled="saving">
          {{ saving ? 'Guardando…' : 'Guardar' }}
        </button>
        <button v-if="editing" class="text-button" type="button" @click="cancel">Cancelar</button>
      </div>
      <div v-if="calculator" class="actions">
        <button class="btn btn-primary" type="submit" :disabled="saving">
          {{ saving ? 'Guardando…' : 'Guardar y volver a la calculadora' }}
        </button>
        <RouterLink :to="calculator.back">Volver sin guardar</RouterLink>
      </div>
      <p v-if="error" class="error" role="alert">{{ error }}</p>
    </form>
    <p v-if="saved" class="saved" role="status">Lluvia guardada.</p>
  </div>
</template>

<style scoped>
.season-rainfall {
  display: grid;
  gap: 8px;
}

.summary {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  padding-top: 10px;
  border-top: 1px solid var(--color-border);
}

.summary p {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 4px 8px;
}

.summary strong {
  font-variant-numeric: tabular-nums;
}

.summary .text-button {
  min-height: 44px;
  padding: 0 8px;
}

.rainfall {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

label {
  font-weight: 600;
}

.row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 12px;
}

.row .text-button {
  min-height: 44px;
}

input {
  width: 120px;
  min-height: 48px;
  padding: 0 14px;
  border: 1.5px solid var(--color-field-border);
  border-radius: 10px;
  background: var(--color-surface);
  color: var(--color-text);
  font: inherit;
  font-variant-numeric: tabular-nums;
}

.saved {
  color: var(--color-success);
}

.notice {
  margin-bottom: 8px;
}

.actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 16px;
  align-items: center;
  margin-top: 4px;
}

.actions a {
  display: inline-flex;
  align-items: center;
  min-height: 44px;
  font-weight: 600;
}

@media (max-width: 767px) {
  .rainfall.collapsed {
    display: none;
  }
}
</style>
