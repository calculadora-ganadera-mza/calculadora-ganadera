<script setup lang="ts">
import PageHeader from '@/components/PageHeader.vue'
import { onMounted, ref } from 'vue'
import { ApiError } from '@/api/errors'
import { listAnimalCategories, type AnimalCategory } from '@/api/herds'
import { listParameters, updateAnimalCategory, updateParameter } from '@/api/referenceData'

// Cada fila guarda lo que se está editando y el resultado del último guardado
interface ParameterRow {
  key: string
  description: string
  unit: string
  draft: number | ''
  status: string
  error: string
}

interface CategoryRow {
  category: AnimalCategory
  name: string
  cowEquivalent: number | ''
  summerWater: number | ''
  winterWater: number | ''
  status: string
  error: string
}

const parameters = ref<ParameterRow[]>([])
const categories = ref<CategoryRow[]>([])
const loading = ref(true)
const loadError = ref('')

const toCategoryRow = (category: AnimalCategory): CategoryRow => ({
  category,
  name: category.name,
  cowEquivalent: category.cow_equivalent,
  summerWater: category.summer_water_l_day,
  winterWater: category.winter_water_l_day,
  status: '',
  error: '',
})

async function load() {
  loading.value = true
  loadError.value = ''
  try {
    const [loadedParameters, loadedCategories] = await Promise.all([
      listParameters(),
      listAnimalCategories(),
    ])
    parameters.value = loadedParameters.map((p) => ({
      key: p.key,
      description: p.description,
      unit: p.unit,
      draft: p.value ?? '',
      status: '',
      error: '',
    }))
    categories.value = loadedCategories.map(toCategoryRow)
  } catch {
    loadError.value = 'No se pudieron cargar los valores de referencia.'
  } finally {
    loading.value = false
  }
}

const messageOf = (err: unknown, fallback: string) =>
  err instanceof ApiError ? err.message : fallback

async function saveParameter(row: ParameterRow) {
  row.status = ''
  row.error = ''
  if (row.draft !== '' && row.draft <= 0) {
    row.error = 'El valor tiene que ser mayor que 0.'
    return
  }
  try {
    const saved = await updateParameter(row.key, row.draft === '' ? null : row.draft)
    row.draft = saved.value ?? ''
    row.status = 'Guardado.'
  } catch (err) {
    row.error = messageOf(err, 'No se pudo guardar. Volver a intentar.')
  }
}

async function saveCategory(row: CategoryRow) {
  row.status = ''
  row.error = ''
  const numbers = [row.cowEquivalent, row.summerWater, row.winterWater]
  if (!row.name.trim()) {
    row.error = 'El nombre no puede quedar vacío.'
    return
  }
  if (numbers.some((value) => value === '' || value <= 0)) {
    row.error = 'El EV y el agua tienen que ser mayores que 0.'
    return
  }
  try {
    const saved = await updateAnimalCategory(row.category.id, {
      name: row.name.trim(),
      cow_equivalent: Number(row.cowEquivalent),
      summer_water_l_day: Number(row.summerWater),
      winter_water_l_day: Number(row.winterWater),
    })
    Object.assign(row, toCategoryRow(saved), { status: 'Guardado.' })
  } catch (err) {
    row.error = messageOf(err, 'No se pudo guardar. Volver a intentar.')
  }
}

onMounted(load)
</script>

<template>
  <div class="page">
    <PageHeader
      title="Administración"
      subtitle="Un cambio se aplica en el próximo cálculo."
      back="/account"
      back-label="Volver a Cuenta"
    />

    <p v-if="loading" class="hint" role="status">Cargando…</p>
    <div v-else-if="loadError" class="panel" role="alert">
      <p class="error">{{ loadError }}</p>
      <button type="button" class="btn" @click="load">Reintentar</button>
    </div>

    <template v-else>
      <section class="panel admin-card" aria-labelledby="parameters-title">
        <h2 id="parameters-title">Parámetros</h2>
        <table class="data-table stack-table">
          <thead>
            <tr>
              <th scope="col">Parámetro</th>
              <th scope="col">Valor</th>
              <th scope="col">Unidad</th>
              <th scope="col"><span class="visually-hidden">Acciones</span></th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="row in parameters" :key="row.key">
              <td class="row-title">
                <label :for="`param-${row.key}`">{{ row.description }}</label>
                <code>{{ row.key }}</code>
              </td>
              <td data-label="Valor">
                <input
                  :id="`param-${row.key}`"
                  v-model.number="row.draft"
                  type="number"
                  step="any"
                  min="0"
                  placeholder="Sin cargar"
                />
              </td>
              <td data-label="Unidad">{{ row.unit }}</td>
              <td class="row-actions">
                <button type="button" class="btn" @click="saveParameter(row)">
                  Guardar<span class="visually-hidden"> {{ row.description }}</span>
                </button>
                <p v-if="row.error" class="error" role="alert">{{ row.error }}</p>
                <p v-if="row.status" class="saved" role="status">{{ row.status }}</p>
              </td>
            </tr>
          </tbody>
        </table>
      </section>

      <section class="panel admin-card" aria-labelledby="categories-title">
        <h2 id="categories-title">Categorías de animales</h2>
        <table class="data-table stack-table">
          <thead>
            <tr>
              <th scope="col">Nombre</th>
              <th scope="col">EV</th>
              <th scope="col">Agua en verano (L/día)</th>
              <th scope="col">Agua en invierno (L/día)</th>
              <th scope="col"><span class="visually-hidden">Acciones</span></th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="row in categories" :key="row.category.id">
              <td class="row-title">
                <input
                  v-model="row.name"
                  type="text"
                  maxlength="100"
                  :aria-label="`Nombre de ${row.category.code}`"
                />
                <code>{{ row.category.code }}</code>
              </td>
              <td data-label="EV">
                <input
                  v-model.number="row.cowEquivalent"
                  type="number"
                  step="any"
                  min="0"
                  :aria-label="`EV de ${row.category.name}`"
                />
              </td>
              <td data-label="Agua en verano (L/día)">
                <input
                  v-model.number="row.summerWater"
                  type="number"
                  step="any"
                  min="0"
                  :aria-label="`Agua en verano de ${row.category.name}`"
                />
              </td>
              <td data-label="Agua en invierno (L/día)">
                <input
                  v-model.number="row.winterWater"
                  type="number"
                  step="any"
                  min="0"
                  :aria-label="`Agua en invierno de ${row.category.name}`"
                />
              </td>
              <td class="row-actions">
                <button type="button" class="btn" @click="saveCategory(row)">
                  Guardar<span class="visually-hidden"> {{ row.category.name }}</span>
                </button>
                <p v-if="row.error" class="error" role="alert">{{ row.error }}</p>
                <p v-if="row.status" class="saved" role="status">{{ row.status }}</p>
              </td>
            </tr>
          </tbody>
        </table>
      </section>
    </template>
  </div>
</template>

<style scoped>
.admin-card {
  display: grid;
  gap: 12px;
}

.admin-card h2 {
  font-size: 1.2rem;
}

td label {
  display: block;
  font-weight: 600;
}

code {
  display: block;
  margin-top: 2px;
  color: var(--color-text-muted);
  font-size: 0.85rem;
}

input {
  width: 100%;
  min-width: 90px;
  min-height: 48px;
  padding: 0 12px;
  border: 1.5px solid var(--color-field-border);
  border-radius: 10px;
  background: var(--color-surface);
  color: var(--color-text);
  font: inherit;
  font-variant-numeric: tabular-nums;
}

.error,
.saved {
  margin-top: 4px;
  font-size: 0.95rem;
}

.saved {
  color: var(--color-success);
}

/* Celular: cada fila es una tarjeta; el título va arriba y los campos debajo */
@media (max-width: 767px) {
  .admin-card {
    padding: 0;
    border: 0;
    background: none;
  }

  .stack-table td.row-title {
    display: block;
  }

  .stack-table td[data-label] {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 140px;
    align-items: center;
  }
}

@media (min-width: 768px) {
  .admin-card {
    padding: 24px;
    overflow-x: auto;
  }

  td {
    vertical-align: top;
  }
}
</style>
