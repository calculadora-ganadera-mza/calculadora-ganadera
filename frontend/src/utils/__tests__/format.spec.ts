import { describe, expect, it } from 'vitest'
import { formatDateTime, formatDay } from '../format'

describe('formatDateTime', () => {
  it('muestra la fecha y la hora sin coma', () => {
    const text = formatDateTime('2026-12-01T20:58:00Z')

    expect(text).toMatch(/^\d{2}\/12\/2026 a las \d{2}:58$/)
    expect(text).not.toContain(',')
  })

  it('muestra solo la fecha con el año completo', () => {
    expect(formatDay('2026-12-01T12:00:00Z')).toMatch(/^\d{2}\/12\/2026$/)
  })
})
