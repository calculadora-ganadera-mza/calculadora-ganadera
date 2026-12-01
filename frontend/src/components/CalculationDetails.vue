<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink, type RouteLocationRaw } from 'vue-router'
import type { CarryingCapacityResult, CorrectionIndex } from '@/api/carryingCapacity'
import type { AnimalCategory, HerdData } from '@/api/herds'
import { loadedAnimals, RANGE_CONDITION_LABELS } from '@/utils/herd'
import { formatDate } from '@/utils/season'
import { integer, oneDecimal, upToOneDecimal } from '@/utils/format'

const props = defineProps<{
  result: CarryingCapacityResult
  rainfallMm: number
  herd: HerdData
  categories: AnimalCategory[]
  // Solo si se simularon; si no, el cálculo usa el valor de referencia
  bullsPer100Cows?: number
  // Dónde se cambia cada dato; sin enlaces cuando se muestran valores simulados
  links?: { rainfall: RouteLocationRaw; sector: RouteLocationRaw }
}>()

// Los índices se muestran como los carga el administrador, sin redondear a un decimal
const indexNumber = new Intl.NumberFormat('es-AR', { maximumFractionDigits: 3 })

const percent = (rate: number | null) =>
  rate === null ? 'Sin cargar' : `${upToOneDecimal.format(rate * 100)} %`
const yesNo = (value: boolean) => (value ? 'Sí' : 'No')

const rangeCondition = computed(() => RANGE_CONDITION_LABELS[props.herd.range_condition])

// Una fila por dato, con el enlace a donde se cambia
const rows = computed(() => {
  const { herd, result, links } = props
  const refill = result.water.refill_l_day
  const sector = links?.sector
  return [
    {
      label: 'Lluvia de la campaña anterior',
      value: `${upToOneDecimal.format(props.rainfallMm)} mm`,
      change: 'la lluvia',
      to: links?.rainfall,
    },
    {
      label: 'Estado del campo',
      value: rangeCondition.value,
      change: 'el estado del campo',
      to: sector,
    },
    {
      label: 'Rodeo cargado',
      value: 'Sin animales',
      animals: loadedAnimals(herd, props.categories),
      change: 'el rodeo',
      to: sector,
    },
    {
      label: 'Reposición del rodeo',
      value: percent(herd.replacement_rate),
      change: 'la reposición',
      to: sector,
    },
    { label: 'Destete', value: percent(herd.weaning_rate), change: 'el destete', to: sector },
    {
      label: 'Inicio del entore',
      value: herd.breeding_start ? formatDate(herd.breeding_start) : 'Sin cargar',
      change: 'el inicio del entore',
      to: sector,
    },
    {
      label: 'Destete precoz',
      value: yesNo(herd.early_weaning),
      change: 'el destete precoz',
      to: sector,
    },
    {
      label: 'Suplementación',
      value: yesNo(herd.supplemented),
      change: 'la suplementación',
      to: sector,
    },
    ...(props.bullsPer100Cows === undefined
      ? []
      : [{ label: 'Toros cada 100 vacas', value: upToOneDecimal.format(props.bullsPer100Cows) }]),
    {
      label: 'Superficie aprovechable',
      value: `${oneDecimal.format(result.usable_area_ha)} de ${oneDecimal.format(result.area_ha)} ha`,
      change: 'las aguadas o el contorno del sector',
      to: sector,
    },
    {
      label: 'Reposición de las aguadas',
      value: refill === null ? 'Sin datos' : `${integer.format(refill)} L/día`,
      change: 'los litros de las aguadas',
      to: sector,
    },
  ]
})

const INDEX_NAMES: Record<CorrectionIndex['code'], string> = {
  range_condition: 'Índice por estado del campo',
  early_weaning: 'Índice por destete precoz',
  supplementation: 'Índice por suplementación',
}

function indexName(index: CorrectionIndex) {
  const name = INDEX_NAMES[index.code]
  return index.code === 'range_condition' ? `${name} (${rangeCondition.value.toLowerCase()})` : name
}

function indexValue(index: CorrectionIndex) {
  if (!index.applies) return 'No marcado'
  return index.value === null ? 'Sin valor' : indexNumber.format(index.value)
}
</script>

<template>
  <div class="details">
    <section class="panel used" aria-labelledby="used-data-heading">
      <h2 id="used-data-heading">Datos usados</h2>
      <dl class="data-list">
        <div v-for="row in rows" :key="row.label">
          <dt>{{ row.label }}</dt>
          <dd>
            <ul v-if="row.animals?.length">
              <li v-for="animal in row.animals" :key="animal.id">
                <span>{{ animal.name }}</span> <span>{{ animal.quantity }}</span>
              </li>
            </ul>
            <template v-else>{{ row.value }}</template>
          </dd>
          <RouterLink v-if="row.to" :to="row.to">
            Cambiar <span class="visually-hidden">{{ row.change }}</span>
          </RouterLink>
        </div>
      </dl>
    </section>

    <section class="panel breakdown" aria-labelledby="breakdown-heading">
      <h2 id="breakdown-heading">Desglose del cálculo</h2>
      <dl class="data-list">
        <div>
          <dt>Lluvia de la campaña anterior</dt>
          <dd>{{ upToOneDecimal.format(rainfallMm) }} <span class="unit">mm</span></dd>
        </div>
        <div>
          <dt>Forraje consumible</dt>
          <dd>
            {{ oneDecimal.format(result.pasture_breakdown.consumable_forage_kg_ha_year) }}
            <span class="unit">kg MS/ha/año</span>
          </dd>
        </div>
        <div>
          <dt>Consumo anual de un EV</dt>
          <dd>
            {{ integer.format(result.pasture_breakdown.cow_equivalent_dm_intake_kg_year) }}
            <span class="unit">kg MS</span>
          </dd>
        </div>
        <div>
          <dt>Receptividad base</dt>
          <dd>
            {{
              oneDecimal.format(
                result.pasture_breakdown.base_carrying_capacity_ha_per_cow_equivalent,
              )
            }}
            <span class="unit">ha/EV</span>
          </dd>
        </div>
        <div v-for="index in result.pasture_breakdown.indices" :key="index.code">
          <dt>{{ indexName(index) }}</dt>
          <dd :class="{ muted: !index.applies || index.value === null }">
            {{ indexValue(index) }}
          </dd>
        </div>
        <div>
          <dt>Receptividad corregida</dt>
          <dd>
            {{ oneDecimal.format(result.carrying_capacity_ha_per_cow_equivalent) }}
            <span class="unit">ha/EV</span>
          </dd>
        </div>
        <div>
          <dt>Superficie aprovechable</dt>
          <dd>{{ oneDecimal.format(result.usable_area_ha) }} <span class="unit">ha</span></dd>
        </div>
        <div>
          <dt>Límite por pasto</dt>
          <dd>
            {{ oneDecimal.format(result.pasture_limit_cow_equivalents) }}
            <span class="unit">EV</span>
          </dd>
        </div>
      </dl>
    </section>
  </div>
</template>

<style scoped>
.details {
  display: grid;
  gap: 16px;
}

.used,
.breakdown {
  padding: 0;
  overflow: hidden;
}

h2 {
  padding: 16px 20px 4px;
  font-size: 1.15rem;
}

.data-list {
  border: 0;
  border-radius: 0;
}

.muted {
  color: var(--color-text-muted);
  font-weight: 500;
}

@media (min-width: 768px) {
  .details {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    align-items: start;
    gap: 24px;
  }

  h2 {
    padding: 24px 24px 8px;
  }

  .data-list > div {
    padding-inline: 24px;
  }
}

/* Pantallas medianas: con el menú lateral no entran dos columnas */
@media (min-width: 768px) and (max-width: 1099px) {
  .details {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
