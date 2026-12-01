<script setup lang="ts">
import PageHeader from '@/components/PageHeader.vue'
import { onMounted, ref } from 'vue'
import { RouterLink } from 'vue-router'
import {
  deleteCarryingCapacityCalculation,
  listUserCarryingCapacityCalculations,
  type CarryingCapacityCalculationSummary,
} from '@/api/carryingCapacity'
import { ApiError } from '@/api/errors'
import AppModal from '@/components/AppModal.vue'
import { oneDecimal, upToOneDecimal } from '@/utils/format'
import { seasonName } from '@/utils/season'

const history = ref<CarryingCapacityCalculationSummary[]>([])
const loading = ref(true)
const error = ref('')
const pendingDelete = ref<CarryingCapacityCalculationSummary | null>(null)
const deletingId = ref<number | null>(null)
const deleteError = ref('')

const dateFormat = new Intl.DateTimeFormat('es-AR', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
})
const dateTimeFormat = new Intl.DateTimeFormat('es-AR', {
  dateStyle: 'short',
  timeStyle: 'short',
})

function itemContext(item: CarryingCapacityCalculationSummary): string {
  const season = seasonName(item.season_start_date, item.season_end_date)
  return `${item.production_unit_name} en ${item.scenario_name} para la campaña ${season}`
}

async function loadHistory() {
  loading.value = true
  error.value = ''
  deleteError.value = ''
  try {
    history.value = await listUserCarryingCapacityCalculations()
  } catch (err) {
    error.value = err instanceof ApiError ? err.message : 'No se pudo cargar el historial.'
  } finally {
    loading.value = false
  }
}

function askDelete(item: CarryingCapacityCalculationSummary) {
  if (deletingId.value !== null) return
  deleteError.value = ''
  pendingDelete.value = item
}

function cancelDelete() {
  if (deletingId.value !== null) return
  pendingDelete.value = null
}

async function confirmDelete() {
  const target = pendingDelete.value
  if (!target || deletingId.value !== null) return
  deletingId.value = target.id
  deleteError.value = ''
  try {
    await deleteCarryingCapacityCalculation(target.id)
    history.value = history.value.filter((item) => item.id !== target.id)
    pendingDelete.value = null
  } catch (err) {
    deleteError.value = err instanceof ApiError ? err.message : 'No se pudo borrar el cálculo.'
  } finally {
    deletingId.value = null
  }
}

onMounted(loadHistory)
</script>

<template>
  <div class="page">
    <PageHeader title="Calculadoras" />
    <article class="panel calculator-card">
      <div>
        <h2>Receptividad</h2>
        <p>Cuántos animales soporta un sector.</p>
      </div>
      <RouterLink class="btn btn-primary" :to="{ name: 'carrying-capacity' }">
        Calcular receptividad
      </RouterLink>
    </article>

    <section class="panel history" aria-labelledby="history-heading">
      <h2 id="history-heading">Cálculos guardados</h2>
      <p v-if="loading" class="hint pad">Cargando cálculos guardados…</p>
      <div v-else-if="error" class="pad" role="alert">
        <p class="error">{{ error }}</p>
        <button class="btn" type="button" @click="loadHistory">Reintentar</button>
      </div>
      <p v-else-if="!history.length" class="hint pad">
        Todavía no hay cálculos de receptividad guardados.
      </p>
      <template v-else>
        <p v-if="deleteError && !pendingDelete" class="error pad" role="alert">
          {{ deleteError }}
        </p>
        <table class="data-table history-table">
          <thead>
            <tr>
              <th scope="col">Sector</th>
              <th scope="col">Campaña</th>
              <th scope="col">Tipo</th>
              <th scope="col" class="number">Rodeo máximo</th>
              <th scope="col" class="number">Receptividad</th>
              <th scope="col" class="number">Lluvia</th>
              <th scope="col">Guardado</th>
              <th scope="col"><span class="visually-hidden">Acciones</span></th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="item in history" :key="item.id" class="history-item">
              <td class="name">
                <RouterLink
                  class="row-link"
                  :to="{
                    name: 'carrying-capacity-saved',
                    params: { calculationId: item.id },
                  }"
                >
                  {{ item.production_unit_name }}
                  <span class="visually-hidden">: ver cálculo de {{ itemContext(item) }}</span>
                </RouterLink>
                <span class="hint">{{ item.scenario_name }}</span>
                <span class="hint mobile-only">
                  {{
                    item.kind === 'result' ? 'Resultado de la campaña' : 'Simulación de la campaña'
                  }}
                  {{ seasonName(item.season_start_date, item.season_end_date) }}
                </span>
              </td>
              <td class="desktop-cell">
                Campaña {{ seasonName(item.season_start_date, item.season_end_date) }}
              </td>
              <td class="desktop-cell">
                <span class="tag">
                  {{ item.kind === 'result' ? 'Resultado de la campaña' : 'Simulación' }}
                </span>
              </td>
              <td class="number desktop-cell">
                {{ oneDecimal.format(item.max_herd_cow_equivalents) }} EV
              </td>
              <td class="number desktop-cell">
                {{ oneDecimal.format(item.carrying_capacity_ha_per_cow_equivalent) }} ha/EV
              </td>
              <td class="number desktop-cell">{{ upToOneDecimal.format(item.rainfall_mm) }} mm</td>
              <td class="desktop-cell">
                <time
                  :datetime="item.created_at"
                  :title="dateTimeFormat.format(new Date(item.created_at))"
                >
                  {{ dateFormat.format(new Date(item.created_at)) }}
                </time>
              </td>
              <td class="row-actions">
                <button
                  class="text-button danger"
                  type="button"
                  :disabled="deletingId !== null"
                  @click="askDelete(item)"
                >
                  {{ deletingId === item.id ? 'Borrando…' : 'Borrar' }}
                  <span class="visually-hidden">cálculo de {{ itemContext(item) }}</span>
                </button>
              </td>
            </tr>
          </tbody>
        </table>
      </template>
    </section>

    <AppModal v-if="pendingDelete" title="Borrar cálculo guardado" @close="cancelDelete">
      <p>
        ¿Borrar
        {{ pendingDelete.kind === 'result' ? 'este resultado de la campaña' : 'esta simulación' }}
        de <strong>{{ pendingDelete.production_unit_name }}</strong> en
        <strong>{{ pendingDelete.scenario_name }}</strong> (campaña
        {{ seasonName(pendingDelete.season_start_date, pendingDelete.season_end_date) }})? Esta
        acción no se puede deshacer.
      </p>
      <p v-if="deleteError" class="error modal-error" role="alert">{{ deleteError }}</p>
      <div class="modal-actions">
        <button class="btn" type="button" :disabled="deletingId !== null" @click="cancelDelete">
          Cancelar
        </button>
        <button
          class="btn danger-button"
          type="button"
          :disabled="deletingId !== null"
          @click="confirmDelete"
        >
          {{ deletingId !== null ? 'Borrando…' : 'Borrar' }}
        </button>
      </div>
    </AppModal>
  </div>
</template>

<style scoped>
.calculator-card {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.calculator-card h2 {
  font-size: 1.25rem;
}

.calculator-card p {
  font-size: 1.05rem;
}

.history {
  padding: 0;
  overflow: hidden;
}

.history h2 {
  padding: 18px 20px 12px;
}

.pad {
  padding: 0 20px 16px;
}

/* Celular: una fila por cálculo, que se toca entera para abrirlo */
.history-table thead,
.desktop-cell {
  display: none;
}

.history-table tbody tr {
  position: relative;
  display: flex;
  align-items: center;
  gap: 12px;
  min-height: 76px;
  padding: 14px 20px;
  border-top: 1px solid var(--color-border);
}

.history-table td {
  padding: 0;
  border: 0;
}

.history-table .name {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 2px;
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

/* «Borrar» queda por encima del enlace de la fila */
.row-actions {
  position: relative;
  z-index: 1;
}

.row-actions .text-button {
  min-height: 44px;
}

.modal-actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 10px;
  margin-top: 16px;
}

.danger-button {
  border-color: var(--color-danger);
  background: var(--color-danger);
  color: #fff;
}

@media (min-width: 768px) {
  .calculator-card {
    flex-direction: row;
    justify-content: space-between;
    align-items: center;
  }

  .history {
    padding: 24px;
  }

  .history h2 {
    padding: 0 0 12px;
    font-size: 1.25rem;
  }

  .pad {
    padding: 0;
  }

  .history-table thead {
    display: table-header-group;
  }

  .history-table tbody tr {
    display: table-row;
    min-height: 0;
    padding: 0;
  }

  .history-table td {
    height: 58px;
    padding: 10px;
    border-bottom: 1px solid var(--color-border);
  }

  .history-table .name {
    display: table-cell;
  }

  .history-table .name .hint {
    display: block;
    font-size: 0.9rem;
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

  .row-actions {
    text-align: right;
  }
}
</style>
