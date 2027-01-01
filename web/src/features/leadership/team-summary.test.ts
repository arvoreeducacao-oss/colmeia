import { describe, expect, it } from 'vitest'
import type { CalendarItem } from './api.js'
import { nextTalk } from './team-summary.js'

const now = new Date('2026-12-16T15:00:00Z')
const talk = (startsAt: string, status: CalendarItem['status'] = 'scheduled'): CalendarItem => ({
  person: { id: '0b0f6d1e-6c52-4c1e-9f3a-2f6d3f1c7a10', name: 'Caetano Ribas', preferredName: null },
  startsAt,
  status,
  onCalendar: true,
})

describe('the next talk of a leader', () => {
  it('is the first one still to come, with the day in words when it is close', () => {
    const later = talk('2026-12-21T17:00:00Z')
    expect(nextTalk([later, talk('2026-12-16T17:00:00Z')], now)).toBe('Caetano, hoje às 14:00')
    expect(nextTalk([later, talk('2026-12-17T17:30:00Z')], now)).toBe('Caetano, amanhã às 14:30')
    expect(nextTalk([later], now)).toBe('Caetano, seg, 21 de dez às 14:00')
  })

  it('leaves out what already happened and what was cancelled', () => {
    const past = talk('2026-12-16T14:00:00Z')
    const cancelled = talk('2026-12-18T14:00:00Z', 'cancelled')
    expect(nextTalk([past, cancelled], now)).toBe('Nenhuma 1:1 marcada')
    expect(nextTalk([], now)).toBe('Nenhuma 1:1 marcada')
  })
})
