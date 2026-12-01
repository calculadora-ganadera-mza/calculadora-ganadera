<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import {
  deleteCarryingCapacityCalculation,
  getCarryingCapacityCalculation,
  type CarryingCapacityCalculation,
} from '@/api/carryingCapacity'
import { ApiError } from '@/api/errors'
import { listParameters, type Parameter } from '@/api/referenceData'
import AppModal from '@/components/AppModal.vue'
import CalculationDetails from '@/components/CalculationDetails.vue'
import CarryingCapacityResults from '@/components/CarryingCapacityResults.vue'
import PageHeader from '@/components/PageHeader.vue'
import { oneDecimal, upToOneDecimal } from '@/utils/format'
import { seasonName } from '@/utils/season'

const route = useRoute()
const router = useRouter()
const calculation = ref<CarryingCapacityCalculation>()
const parametersByKey = ref<Map<string, Parameter>>(new Map())
const parametersError = ref(false)
const loading = ref(true)
const error = ref('')
const confirmingDelete = ref(false)
const deleting = ref(false)
const deleteError = ref('')

const dateTimeFormat = new Intl.DateTimeFormat('es-AR', {
  dateStyle: 'short',
  timeStyle: 'short',
})
const parameterFormat = new Intl.NumberFormat('es-AR', { maximumFractionDigits: 4 })

const kindLabel = computed(() =>
  calculation.value?.kind === 'result' ? 'Resultado de la campaña' : 'Simulación',
)

const savedAtLabel = computed(() =>
  calculation.value ? dateTimeFormat.format(new Date(calculation.value.created_at)) : '',
)

const parameterRows = computed(() => {
  if (!calculation.value) return []
  return Object.entries(calculation.value.reference_values.parameters)
    .map(([key, value]) => {
      const meta = parametersByKey.value.get(key)
      const formatted =
        value === null
          ? 'Sin valor'
          : meta?.unit
            ? `${parameterFormat.format(value)} ${meta.unit}`
            : parameterFormat.format(value)
      return { key, description: meta?.description ?? key, formatted }
    })
    .sort((a, b) => a.description.localeCompare(b.description, 'es'))
})

async function load() {
  loading.value = true
  error.value = ''
  deleteError.value = ''
  parametersError.value = false
  calculation.value = undefined
  const id = Number(route.params.calculationId)
  if (!Number.isInteger(id) || id <= 0) {
    error.value = 'No se encontró el cálculo guardado.'
    loading.value = false
    return
  }
  try {
    const [saved, parameters] = await Promise.all([
      getCarryingCapacityCalculation(id),
      listParameters().catch(() => {
        parametersError.value = true
        return [] as Parameter[]
      }),
    ])
    calculation.value = saved
    parametersByKey.value = new Map(parameters.map((parameter) => [parameter.key, parameter]))
  } catch (err) {
    error.value = err instanceof ApiError ? err.message : 'No se pudo cargar el cálculo guardado.'
  } finally {
    loading.value = false
  }
}

function askDelete() {
  if (deleting.value) return
  deleteError.value = ''
  confirmingDelete.value = true
}

function cancelDelete() {
  if (deleting.value) return
  confirmingDelete.value = false
}

async function confirmDelete() {
  if (!calculation.value || deleting.value) return
  deleting.value = true
  deleteError.value = ''
  try {
    await deleteCarryingCapacityCalculation(calculation.value.id)
    confirmingDelete.value = false
    await router.push({ name: 'calculators' })
  } catch (err) {
    deleteError.value = err instanceof ApiError ? err.message : 'No se pudo borrar el cálculo.'
  } finally {
    deleting.value = false
  }
}

onMounted(load)
watch(
  () => route.params.calculationId,
  () => {
    load()
  },
)
</script>

<template>
  <div class="page">
    <PageHeader
      title="Receptividad"
      :subtitle="
        calculation
          ? `${calculation.production_unit_name}, campaña ${seasonName(calculation.season_start_date, calculation.season_end_date)}`
          : 'Cálculo guardado'
      "
      back="/calculators"
      back-label="Volver a Calculadoras"
    >
      <template v-if="calculation" #title-extra>
        <span class="tag kind-tag desktop-only">{{ kindLabel }}</span>
      </template>
      <template v-if="calculation" #actions>
        <button class="btn danger-button" type="button" :disabled="deleting" @click="askDelete">
          Borrar<span class="desktop-only">&nbsp;cálculo</span>
        </button>
      </template>
    </PageHeader>
    <nav class="breadcrumb desktop-only" aria-label="Ubicación">
      <RouterLink to="/calculators">Calculadoras</RouterLink>
      <span aria-hidden="true">›</span>
      <span>Cálculo guardado</span>
    </nav>

    <p v-if="loading" class="hint" role="status">Cargando cálculo guardado…</p>
    <div v-else-if="error" class="panel" role="alert">
      <p class="error">{{ error }}</p>
      <button type="button" class="btn" @click="load">Reintentar</button>
    </div>
    <template v-else-if="calculation">
      <dl class="context-list">
        <div>
          <dt>Tipo</dt>
          <dd>{{ kindLabel }}</dd>
        </div>
        <div>
          <dt>Escenario</dt>
          <dd>{{ calculation.scenario_name }}</dd>
        </div>
        <div>
          <dt>Guardado</dt>
          <dd>{{ savedAtLabel }}</dd>
        </div>
      </dl>
      <p v-if="deleteError && !confirmingDelete" class="error" role="alert">{{ deleteError }}</p>

      <CarryingCapacityResults
        :result="calculation.result"
        :rainfall-mm="calculation.input.rainfall_mm"
      >
        <template #details>
          <CalculationDetails
            :result="calculation.result"
            :rainfall-mm="calculation.input.rainfall_mm"
            :herd="calculation.input"
            :categories="calculation.reference_values.animal_categories"
            :bulls-per100-cows="calculation.input.bulls_per_100_cows"
          />
          <details class="panel reference-values">
            <summary>Valores con los que se calculó</summary>
            <div class="reference-body">
              <div class="table-wrap">
                <table class="data-table">
                  <caption>
                    Categorías animales
                  </caption>
                  <thead>
                    <tr>
                      <th scope="col">Categoría</th>
                      <th scope="col" class="number">EV</th>
                      <th scope="col" class="number">Agua verano (L/día)</th>
                      <th scope="col" class="number">Agua invierno (L/día)</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr
                      v-for="category in calculation.reference_values.animal_categories"
                      :key="category.id"
                    >
                      <td>{{ category.name }}</td>
                      <td class="number">{{ oneDecimal.format(category.cow_equivalent) }}</td>
                      <td class="number">
                        {{ upToOneDecimal.format(category.summer_water_l_day) }}
                      </td>
                      <td class="number">
                        {{ upToOneDecimal.format(category.winter_water_l_day) }}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
              <div v-if="parameterRows.length" class="table-wrap">
                <p v-if="parametersError" class="hint" role="status">
                  No se pudieron cargar las descripciones de los parámetros.
                </p>
                <table class="data-table">
                  <caption>
                    Parámetros
                  </caption>
                  <thead>
                    <tr>
                      <th scope="col">Parámetro</th>
                      <th scope="col" class="number">Valor</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr v-for="row in parameterRows" :key="row.key">
                      <td>{{ row.description }}</td>
                      <td class="number">{{ row.formatted }}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          </details>
        </template>
      </CarryingCapacityResults>

      <AppModal v-if="confirmingDelete" title="Borrar cálculo guardado" @close="cancelDelete">
        <p>
          ¿Borrar
          {{ calculation.kind === 'result' ? 'este resultado de la campaña' : 'esta simulación' }}?
          Esta acción no se puede deshacer.
        </p>
        <p v-if="deleteError" class="error modal-error" role="alert">{{ deleteError }}</p>
        <div class="modal-actions">
          <button class="btn" type="button" :disabled="deleting" @click="cancelDelete">
            Cancelar
          </button>
          <button
            class="btn danger-button"
            type="button"
            :disabled="deleting"
            @click="confirmDelete"
          >
            {{ deleting ? 'Borrando…' : 'Borrar' }}
          </button>
        </div>
      </AppModal>
    </template>
  </div>
</template>

<style scoped>
.breadcrumb {
  display: flex;
  gap: 8px;
  color: var(--color-text-muted);
}

.kind-tag {
  background: var(--color-brand-soft);
  color: var(--color-brand-text);
}

.context-list {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 24px;
  margin: 0;
  color: var(--color-text-muted);
}

.context-list div {
  display: flex;
  gap: 6px;
}

.context-list dd {
  margin: 0;
  color: var(--color-text);
  font-weight: 600;
}

.reference-values summary {
  min-height: 44px;
  display: flex;
  align-items: center;
  font-size: 1.1rem;
  font-weight: 700;
  cursor: pointer;
}

.reference-body {
  display: grid;
  gap: 20px;
  margin-top: 12px;
}

.reference-body caption {
  padding-bottom: 8px;
  font-weight: 700;
  text-align: left;
}

.danger-button {
  border-color: var(--color-danger);
  color: var(--color-danger);
}

.modal-actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 10px;
  margin-top: 16px;
}

.modal-actions .danger-button {
  background: var(--color-danger);
  color: #fff;
}
</style>
