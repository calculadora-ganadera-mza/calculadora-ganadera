<script setup lang="ts">
import { computed, ref } from 'vue'
import type { CarryingCapacityResult, LimitedBy } from '@/api/carryingCapacity'
import LoadThermometer from './LoadThermometer.vue'
import MaxBreedingHerd from './MaxBreedingHerd.vue'
import ScaledHerd from './ScaledHerd.vue'
import { integer, oneDecimal, upToOneDecimal } from '@/utils/format'

const props = defineProps<{ result: CarryingCapacityResult; rainfallMm: number }>()

// Aviso del backend con ese código, si llegó alguno
function warning(code: string) {
  return props.result.warnings.find((item) => item.code === code)
}

const LIMITED_BY: Record<LimitedBy, string> = {
  pasture: 'Limita el pasto',
  water: 'Limita el agua',
}

const signed = new Intl.NumberFormat('es-AR', {
  maximumFractionDigits: 0,
  signDisplay: 'exceptZero',
})

// Parte del resultado que se ve. «Datos y cálculo» aparece si la pantalla lo pasa.
type Tab = 'result' | 'herds' | 'water' | 'details'
const tab = ref<Tab>('result')
const TABS: { id: Tab; label: string; short: string }[] = [
  { id: 'result', label: 'Resultado', short: 'Resultado' },
  { id: 'herds', label: 'Rodeo que entra', short: 'Rodeo' },
  { id: 'water', label: 'Agua', short: 'Agua' },
  { id: 'details', label: 'Datos y cálculo', short: 'Datos' },
]

const NO_ESTIMATE = 'Sin estimación'
const NO_DATA = 'Sin datos'

// Fila de la tabla del agua: lo que necesita el límite por pasto en la
// estación, lo que reponen las aguadas y la diferencia entre los dos
function waterRow(season: string, need: number | null) {
  const refill = props.result.water.refill_l_day
  const row = {
    season,
    need: need === null ? NO_ESTIMATE : integer.format(need),
    refill: refill === null ? NO_DATA : integer.format(refill),
  }
  if (need === null || refill === null) return { ...row, difference: '', negative: false }
  // Resta de los valores ya redondeados, para que cierre con lo que se ve
  const difference = Math.round(refill) - Math.round(need)
  return { ...row, difference: signed.format(difference), negative: difference < 0 }
}

const waterRows = computed(() => [
  waterRow('Verano', props.result.water.summer_need_l_day),
  waterRow('Invierno', props.result.water.winter_need_l_day),
])
</script>

<template>
  <div class="results">
    <div class="tabs" role="tablist" aria-label="Partes del resultado">
      <template v-for="item in TABS" :key="item.id">
        <button
          v-if="item.id !== 'details' || $slots.details"
          :id="`result-tab-${item.id}`"
          type="button"
          role="tab"
          :aria-selected="tab === item.id"
          :aria-controls="`result-panel-${item.id}`"
          @click="tab = item.id"
        >
          <span class="mobile-only">{{ item.short }}</span>
          <span class="desktop-only">{{ item.label }}</span>
        </button>
      </template>
    </div>

    <div
      v-show="tab === 'result'"
      id="result-panel-result"
      role="tabpanel"
      aria-labelledby="result-tab-result"
      class="tab-panel"
    >
      <section class="kpis" aria-label="Resultados">
        <div class="kpi max panel main-value">
          <span class="term heading">
            <button type="button" aria-describedby="tip-max">Rodeo máximo</button>
            <span id="tip-max" class="tip" role="tooltip">
              El menor entre el límite por pasto y el límite por agua, con la composición del rodeo
              actual. 1 EV = una vaca con su ternero hasta el destete.
            </span>
          </span>
          <p class="value big">
            {{ oneDecimal.format(result.max_herd.cow_equivalents) }}
            <span class="unit">EV</span>
          </p>
          <p class="sub">{{ LIMITED_BY[result.max_herd.limited_by] }}</p>
        </div>
        <div class="indicators panel">
          <div class="kpi">
            <span class="term">
              <button type="button" aria-describedby="tip-capacity">Receptividad</button>
              <span id="tip-capacity" class="tip" role="tooltip">
                Hectáreas que necesita un EV durante un año, según la lluvia de la campaña anterior
                y los índices de corrección.
              </span>
            </span>
            <p class="value">
              {{ oneDecimal.format(result.carrying_capacity_ha_per_cow_equivalent) }}
              <span class="unit">ha/EV</span>
            </p>
            <p class="sub">
              {{ upToOneDecimal.format(rainfallMm) }} mm de lluvia
              <span v-if="warning('missing_index')" class="tag warn">Falta un índice</span>
            </p>
            <p v-if="warning('missing_index')" class="sub">
              {{ warning('missing_index')?.message }}
            </p>
          </div>
          <div class="kpi">
            <span class="term">
              <button type="button" aria-describedby="tip-pasture">Límite por pasto</button>
              <span id="tip-pasture" class="tip" role="tooltip">
                EV que puede alimentar el pasto del sector en un año: superficie aprovechable ÷
                receptividad.
              </span>
            </span>
            <p class="value">
              {{ oneDecimal.format(result.pasture_limit_cow_equivalents) }}
              <span class="unit">EV</span>
            </p>
            <p class="sub">{{ oneDecimal.format(result.usable_area_ha) }} ha aprovechables</p>
          </div>
          <div class="kpi">
            <span class="term">
              <button type="button" aria-describedby="tip-water">Límite por agua</button>
              <span id="tip-water" class="tip" role="tooltip">
                EV que pueden tomar agua en verano con lo que reponen por día las aguadas del
                sector, según los litros por EV del rodeo actual.
              </span>
            </span>
            <template v-if="result.water.evaluated">
              <p class="value">
                {{ oneDecimal.format(result.water.limit_cow_equivalents) }}
                <span class="unit">EV</span>
              </p>
              <p class="sub">
                {{ integer.format(result.water.refill_l_day) }} L/día de reposición
                <span v-if="warning('partial_water_data')" class="tag warn">Datos parciales</span>
              </p>
              <p v-if="warning('partial_water_data')" class="sub">
                {{ warning('partial_water_data')?.message }}
              </p>
            </template>
            <template v-else>
              <p class="value small">Sin evaluar</p>
              <p class="sub">{{ warning('water_not_evaluated')?.message }}</p>
            </template>
          </div>
        </div>
      </section>
      <LoadThermometer
        :load="result.load_thermometer"
        :max-cow-equivalents="result.max_herd.cow_equivalents"
      />
    </div>

    <div
      v-show="tab === 'herds'"
      id="result-panel-herds"
      role="tabpanel"
      aria-labelledby="result-tab-herds"
      class="tab-panel herds"
    >
      <ScaledHerd
        :herd="result.scaled_herd"
        :current-cow-equivalents="result.load_thermometer.current_cow_equivalents"
      />
      <MaxBreedingHerd :herd="result.max_breeding_herd" :warnings="result.warnings" />
    </div>

    <div
      v-show="tab === 'water'"
      id="result-panel-water"
      role="tabpanel"
      aria-labelledby="result-tab-water"
      class="tab-panel"
    >
      <section class="panel water-need" aria-label="Agua para aprovechar todo el pasto">
        <h2 class="term heading">
          <button type="button" aria-describedby="tip-water-need">
            Agua para aprovechar todo el pasto
          </button>
          <span id="tip-water-need" class="tip" role="tooltip">
            Litros por día que necesitan los
            {{ oneDecimal.format(result.pasture_limit_cow_equivalents) }} EV del límite por pasto,
            con los litros por EV del rodeo actual, comparados con lo que reponen las aguadas.
          </span>
        </h2>
        <p class="hint">
          Para los {{ oneDecimal.format(result.pasture_limit_cow_equivalents) }} EV que permite el
          pasto, en L/día.
        </p>
        <table class="data-table water-table">
          <thead>
            <tr>
              <th scope="col">Estación</th>
              <th scope="col" class="number">Necesitan</th>
              <th scope="col" class="number">Reponen</th>
              <th scope="col" class="number">Diferencia</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="row in waterRows" :key="row.season">
              <th scope="row">{{ row.season }}</th>
              <td class="number">{{ row.need }}</td>
              <td class="number">{{ row.refill }}</td>
              <td class="number" :class="{ negative: row.negative }">{{ row.difference }}</td>
            </tr>
          </tbody>
        </table>
      </section>
    </div>

    <div
      v-if="$slots.details"
      v-show="tab === 'details'"
      id="result-panel-details"
      role="tabpanel"
      aria-labelledby="result-tab-details"
      class="tab-panel"
    >
      <slot name="details" />
    </div>
  </div>
</template>

<style scoped>
.results {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.tabs {
  margin: 0 -16px;
}

.tabs button {
  padding: 0 6px;
}

.tab-panel {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.kpis {
  display: grid;
  gap: 16px;
}

.kpi {
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
}

.value {
  font-size: 1.8rem;
  font-weight: 700;
  line-height: 1.1;
  font-variant-numeric: tabular-nums;
}

.value.big {
  font-size: 2.6rem;
}

.value.small {
  font-size: 1.4rem;
}

.unit {
  color: var(--color-text-muted);
  font-size: 1rem;
  font-weight: 500;
}

.sub {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
  color: var(--color-text-muted);
  font-variant-numeric: tabular-nums;
}

/* Celular: los tres indicadores en filas dentro de una tarjeta */
.indicators {
  display: grid;
}

.indicators .kpi {
  padding: 12px 0;
  border-top: 1px solid var(--color-border);
}

.indicators .kpi:first-child {
  padding-top: 0;
  border-top: 0;
}

.indicators .kpi:last-child {
  padding-bottom: 0;
}

.water-need {
  display: grid;
  gap: 8px;
}

.water-table th[scope='row'] {
  border-bottom: 1px solid var(--color-border);
  color: var(--color-text);
  font-size: 1rem;
  font-weight: 600;
}

.negative {
  color: var(--color-danger);
  font-weight: 700;
}

@media (min-width: 768px) {
  .tabs {
    margin: 0;
    background: none;
  }

  .tabs button {
    flex: none;
    padding: 0 18px;
  }

  .indicators {
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 24px;
  }

  .indicators .kpi,
  .indicators .kpi:first-child,
  .indicators .kpi:last-child {
    padding: 0;
    border-top: 0;
  }

  .herds {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    align-items: start;
    gap: 24px;
  }
}

/* Pantallas anchas: el rodeo máximo al lado de los otros tres indicadores */
@media (min-width: 1100px) {
  .kpis {
    grid-template-columns: minmax(0, 1fr) minmax(0, 3fr);
  }
}

/* Pantallas medianas: con el menú lateral no entran dos columnas */
@media (min-width: 768px) and (max-width: 1099px) {
  .herds {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
