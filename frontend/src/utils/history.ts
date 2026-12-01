// Ayudas de la pantalla de Seguimiento
import type { HistoryEntry } from '@/api/history'

export interface HistoryCategory {
  id: number
  name: string
}

// Categorías con animales en alguna campaña, en el orden de la tabla del servidor
export function historyCategories(entries: HistoryEntry[]): HistoryCategory[] {
  const found = new Map<number, string>()
  for (const entry of entries)
    for (const item of entry.categories)
      if (item.quantity > 0) found.set(item.animal_category_id, item.name)
  return [...found].sort(([a], [b]) => a - b).map(([id, name]) => ({ id, name }))
}

// Cabezas de la categoría en la campaña; null si el sector no tiene rodeo en ella
export function headCount(entry: HistoryEntry, categoryId: number): number | null {
  if (!entry.categories.length) return null
  return entry.categories.find((item) => item.animal_category_id === categoryId)?.quantity ?? 0
}

// 0.65 → 65
export function percent(rate: number | null): number | null {
  return rate === null ? null : Math.round(rate * 100)
}

export interface ComparisonRow {
  label: string
  value: string
  // Cuánto cambió contra la campaña anterior, en palabras; vacío si falta un dato
  change: string
}

// Diferencia en palabras: «2 más», «1 punto menos», «Igual»
function changeText(current: number | null, previous: number | null, unit: [string, string]) {
  if (current === null || previous === null) return ''
  const difference = Math.round((current - previous) * 10) / 10
  if (difference === 0) return 'Igual'
  const amount = Math.abs(difference).toLocaleString('es-AR')
  const word = Math.abs(difference) === 1 ? unit[0] : unit[1]
  return `${amount}${word} ${difference > 0 ? 'más' : 'menos'}`
}

// Campaña más nueva contra la anterior: animales por categoría, destete,
// reposición y lluvia
export function comparisonRows(
  current: HistoryEntry,
  previous: HistoryEntry,
  categories: HistoryCategory[],
): ComparisonRow[] {
  const format = (value: number | null, unit = '') =>
    value === null ? '—' : `${value.toLocaleString('es-AR')}${unit}`
  const rows = categories.map((category) => {
    const now = headCount(current, category.id)
    const before = headCount(previous, category.id)
    return { label: category.name, value: format(now), change: changeText(now, before, ['', '']) }
  })
  const points: [string, string] = [' punto', ' puntos']
  const millimetres: [string, string] = [' mm', ' mm']
  return [
    ...rows,
    {
      label: 'Destete',
      value: format(percent(current.weaning_rate), ' %'),
      change: changeText(percent(current.weaning_rate), percent(previous.weaning_rate), points),
    },
    {
      label: 'Reposición',
      value: format(percent(current.replacement_rate), ' %'),
      change: changeText(
        percent(current.replacement_rate),
        percent(previous.replacement_rate),
        points,
      ),
    },
    {
      label: 'Lluvia',
      value: format(current.rainfall_mm, ' mm'),
      change: changeText(current.rainfall_mm, previous.rainfall_mm, millimetres),
    },
  ]
}
