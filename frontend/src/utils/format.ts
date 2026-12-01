// Formatos de número para mostrar en pantalla, con coma decimal y punto de miles

// Siempre con un decimal: 15,1 o 60,0
export const oneDecimal = new Intl.NumberFormat('es-AR', {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
})

// Hasta un decimal, sin ceros de más: 15,1 o 60
export const upToOneDecimal = new Intl.NumberFormat('es-AR', { maximumFractionDigits: 1 })

// Sin decimales: 4.200
export const integer = new Intl.NumberFormat('es-AR', { maximumFractionDigits: 0 })

const dayFormat = new Intl.DateTimeFormat('es-AR', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
})
const timeFormat = new Intl.DateTimeFormat('es-AR', {
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
})

// "2026-12-01T20:58:00Z" → "01/12/2026"
export function formatDay(iso: string): string {
  return dayFormat.format(new Date(iso))
}

// "2026-12-01T20:58:00Z" → "01/12/2026 a las 17:58", en la hora local
export function formatDateTime(iso: string): string {
  const date = new Date(iso)
  return `${dayFormat.format(date)} a las ${timeFormat.format(date)}`
}
