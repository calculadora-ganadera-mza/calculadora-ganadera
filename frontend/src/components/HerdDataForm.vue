<script setup lang="ts">
import { computed, ref } from 'vue'
import type { AnimalCategory, HerdData, RangeCondition } from '@/api/herds'
import { RANGE_CONDITION_LABELS } from '@/utils/herd'
import { formatDate } from '@/utils/season'

const props = defineProps<{
  categories: AnimalCategory[]
  idPrefix: number | string
  initial?: HerdData
  busy: boolean
  disabled?: boolean
  error: string
  action: string
  // Campaña del rodeo: el entore tiene que caer dentro de ella
  season?: { start_date: string; end_date: string }
}>()
const emit = defineEmits<{ attempt: []; submit: [data: HerdData] }>()

// Aclaraciones de la issue #11 sobre qué animales entran en cada categoría
const HELP: Record<string, string> = {
  cow: 'Con o sin ternero.',
  heifer: 'Sin entorar, de más de un año.',
}

const RANGE_CONDITIONS = Object.entries(RANGE_CONDITION_LABELS).map(([value, label]) => ({
  value: value as RangeCondition,
  label,
}))

// Problema del formulario. Los de las fechas del entore van debajo de su campo.
const validationError = ref('')
const breedingField = ref<'start' | 'end'>()
const initial = props.initial
const quantities = ref<Record<number, number | ''>>(
  Object.fromEntries(
    initial?.categories.map((item) => [item.animal_category_id, item.quantity]) ?? [],
  ),
)
const toPct = (rate?: number | null) => (rate == null ? '' : Number((rate * 100).toPrecision(15)))
const rangeCondition = ref<RangeCondition | ''>(initial?.range_condition ?? '')
const replacementPct = ref<number | ''>(toPct(initial?.replacement_rate))
const weaningPct = ref<number | ''>(toPct(initial?.weaning_rate))
const earlyWeaning = ref(initial?.early_weaning ?? false)
const supplemented = ref(initial?.supplemented ?? false)
const breedingStart = ref(initial?.breeding_start ?? '')
const breedingEnd = ref(initial?.breeding_end ?? '')

const formCategories = computed(() => props.categories.filter((c) => c.code !== 'calf'))

function toRate(pct: number | '', original?: number | null) {
  if (pct === '') return null
  return original != null && pct === toPct(original) ? original : pct / 100
}

// Revisa el formulario; devuelve el primer problema o '' si está bien. Si el
// problema es de una fecha del entore, deja marcado ese campo.
function validate(): string {
  breedingField.value = undefined
  const counts = formCategories.value.map((c) => quantities.value[c.id])
  if (counts.some((q) => q !== '' && q !== undefined && (q < 0 || !Number.isInteger(q))))
    return 'Las cantidades tienen que ser números enteros, sin negativos.'
  if (!rangeCondition.value) return 'Falta elegir el estado del campo.'
  for (const pct of [replacementPct.value, weaningPct.value])
    if (pct !== '' && (pct < 0 || pct > 100)) return 'Los porcentajes van de 0 a 100.'
  if (Boolean(breedingStart.value) !== Boolean(breedingEnd.value)) {
    breedingField.value = breedingStart.value ? 'end' : 'start'
    return 'El entore se carga con inicio y fin, o sin ninguno.'
  }
  if (breedingStart.value && breedingEnd.value <= breedingStart.value) {
    breedingField.value = 'end'
    return 'El fin del entore tiene que ser posterior al inicio.'
  }
  const season = props.season
  if (season && breedingStart.value && breedingStart.value < season.start_date) {
    breedingField.value = 'start'
    return `El entore tiene que empezar desde el ${formatDate(season.start_date)}, cuando empieza la campaña.`
  }
  if (season && breedingEnd.value && breedingEnd.value > season.end_date) {
    breedingField.value = 'end'
    return `El entore tiene que terminar hasta el ${formatDate(season.end_date)}, cuando termina la campaña.`
  }
  const cow = formCategories.value.find((c) => c.code === 'cow')
  const cows = cow ? Number(quantities.value[cow.id] || 0) : 0
  if (cows > 0 && (replacementPct.value === '' || weaningPct.value === '' || !breedingStart.value))
    return 'Si hay vacas, hacen falta el porcentaje de reposición, el de destete y el período de entore.'
  return ''
}

function submit() {
  if (props.busy || props.disabled) return
  emit('attempt')
  validationError.value = validate()
  if (validationError.value || !rangeCondition.value) return

  const data: HerdData = {
    categories: formCategories.value
      .filter((c) => quantities.value[c.id] !== '' && quantities.value[c.id] !== undefined)
      .map((c) => ({ animal_category_id: c.id, quantity: Number(quantities.value[c.id]) })),
    range_condition: rangeCondition.value,
    replacement_rate: toRate(replacementPct.value, initial?.replacement_rate),
    weaning_rate: toRate(weaningPct.value, initial?.weaning_rate),
    early_weaning: earlyWeaning.value,
    supplemented: supplemented.value,
    breeding_start: breedingStart.value || null,
    breeding_end: breedingEnd.value || null,
  }
  emit('submit', data)
}
</script>

<template>
  <form class="herd-form" novalidate @submit.prevent="submit">
    <slot />
    <fieldset :disabled="busy">
      <legend>Animales</legend>
      <p class="hint">Los terneros los calcula la app.</p>
      <div v-for="category in formCategories" :key="category.id" class="field">
        <label :for="`qty-${idPrefix}-${category.id}`">{{ category.name }}</label>
        <input
          :id="`qty-${idPrefix}-${category.id}`"
          v-model.number="quantities[category.id]"
          type="number"
          min="0"
          step="1"
          inputmode="numeric"
        />
        <p v-if="HELP[category.code]" class="hint">{{ HELP[category.code] }}</p>
      </div>
    </fieldset>

    <fieldset :disabled="busy">
      <legend>Datos de la campaña</legend>
      <div class="field">
        <label :for="`range-${idPrefix}`">Estado del campo</label>
        <select :id="`range-${idPrefix}`" v-model="rangeCondition">
          <option value="" disabled>Elegir…</option>
          <option v-for="option in RANGE_CONDITIONS" :key="option.value" :value="option.value">
            {{ option.label }}
          </option>
        </select>
      </div>
      <div class="field">
        <label :for="`replacement-${idPrefix}`">Reposición (%)</label>
        <input
          :id="`replacement-${idPrefix}`"
          v-model.number="replacementPct"
          type="number"
          min="0"
          max="100"
          step="any"
        />
      </div>
      <div class="field">
        <label :for="`weaning-${idPrefix}`">Destete (%)</label>
        <input
          :id="`weaning-${idPrefix}`"
          v-model.number="weaningPct"
          type="number"
          min="0"
          max="100"
          step="any"
        />
      </div>
      <label class="check">
        <input v-model="earlyWeaning" type="checkbox" />
        <span>Destete precoz <span class="hint">Si no se marca, es a los 6 meses.</span></span>
      </label>
      <label class="check">
        <input v-model="supplemented" type="checkbox" />
        <span>Suplementación</span>
      </label>
      <div class="field">
        <label :for="`breeding-start-${idPrefix}`">Inicio del entore</label>
        <input
          :id="`breeding-start-${idPrefix}`"
          v-model="breedingStart"
          type="date"
          :aria-invalid="breedingField === 'start' || undefined"
          :aria-describedby="breedingField === 'start' ? `breeding-error-${idPrefix}` : undefined"
        />
        <p
          v-if="breedingField === 'start'"
          :id="`breeding-error-${idPrefix}`"
          class="error"
          role="alert"
        >
          {{ validationError }}
        </p>
      </div>
      <div class="field">
        <label :for="`breeding-end-${idPrefix}`">Fin del entore</label>
        <input
          :id="`breeding-end-${idPrefix}`"
          v-model="breedingEnd"
          type="date"
          :aria-invalid="breedingField === 'end' || undefined"
          :aria-describedby="breedingField === 'end' ? `breeding-error-${idPrefix}` : undefined"
        />
        <p
          v-if="breedingField === 'end'"
          :id="`breeding-error-${idPrefix}`"
          class="error"
          role="alert"
        >
          {{ validationError }}
        </p>
      </div>
    </fieldset>

    <p v-if="(validationError && !breedingField) || error" class="error" role="alert">
      {{ breedingField ? error : validationError || error }}
    </p>
    <slot name="status" />
    <button class="btn btn-primary" type="submit" :disabled="busy || disabled">{{ action }}</button>
  </form>
</template>

<style scoped>
.herd-form {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

fieldset {
  display: grid;
  gap: 14px;
  margin: 0;
  padding: 0;
  border: 0;
}

legend {
  margin-bottom: 10px;
  padding: 0;
  font-size: 1.1rem;
  font-weight: 700;
}

fieldset + fieldset {
  padding-top: 16px;
  border-top: 1px solid var(--color-border);
}

.check .hint {
  display: block;
}

/* La ayuda de los terneros va arriba de los campos */
fieldset > .hint {
  grid-column: 1 / -1;
}

.btn-primary {
  align-self: stretch;
}

/* Computadora: los campos de a varios por fila */
@media (min-width: 768px) {
  fieldset {
    grid-template-columns: repeat(auto-fill, minmax(200px, 1fr));
    column-gap: 20px;
  }

  .check {
    grid-column: 1 / -1;
  }

  .btn-primary {
    align-self: flex-start;
  }
}
</style>
