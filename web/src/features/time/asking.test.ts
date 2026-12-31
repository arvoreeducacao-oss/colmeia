import { describe, expect, it } from 'vitest'
import type { MyTimeOff } from './api.js'
import { checkAsk } from './asking.js'
import { deadlineNote, isOverdue, mainPeriod, type Period, preferredNote } from './balance.js'
import { mineExample } from './example-data.js'

const today = '2026-12-16'
const range = (startDate: string, endDate: string) => ({ startDate, endDate })
const without: MyTimeOff = { ...mineExample, requests: [] }

describe('checking a request before it is sent', () => {
  it('says how many days are left after the other requests that still wait', () => {
    expect(checkAsk('vacation', range('2027-02-01', '2027-02-08'), mineExample, today)).toEqual({
      days: 8,
      left: 30,
      others: true,
    })
    expect(checkAsk('vacation', range('2027-02-01', '2027-02-08'), without, today)).toEqual({
      days: 8,
      left: 42,
      others: false,
    })
  })

  it('stops the dates the server would refuse', () => {
    const problemOf = (from: string, to: string, mine = without) =>
      checkAsk('vacation', range(from, to), mine, today).problem
    expect(problemOf('2027-01-20', '2027-01-29', mineExample)).toBe('Você já tem um pedido nessas datas.')
    expect(problemOf('2027-02-01', '2027-02-03')).toBe('Férias precisam ter pelo menos 5 dias.')
    expect(problemOf('2027-02-06', '2027-02-15')).toBe('Férias não podem começar em folga ou feriado.')
    expect(problemOf('2027-02-04', '2027-02-15')).toBe(
      'Férias não podem começar nos 2 dias antes de folga ou feriado.',
    )
    expect(problemOf('2027-03-01', '2027-03-31')).toBe('Férias têm até 30 dias.')
  })

  it('stops a request larger than the balance', () => {
    const [period] = mineExample.periods
    const short = { ...without, periods: [{ ...(period as Period), remainingDays: 6 }] }
    expect(checkAsk('vacation', range('2027-02-01', '2027-02-08'), short, today).problem).toBe(
      'Seu saldo não cobre tantos dias. Confira o saldo e escolha um período menor.',
    )
  })

  it('leaves an estimated balance and a day off without a number', () => {
    const estimated = without.periods.map((period) => ({ ...period, estimated: true }))
    const mine = { ...without, periods: estimated }
    expect(checkAsk('vacation', range('2027-02-01', '2027-02-08'), mine, today)).toEqual({ days: 8 })
    expect(checkAsk('day_off', range('2027-02-06', '2027-02-06'), without, today)).toEqual({ days: 1 })
  })
})

describe('the period that leads the balance', () => {
  const period = (change: Partial<Period>): Period => ({ ...(mineExample.periods[0] as Period), ...change })
  const late = period({ acquiredFrom: '2024-03-06', deadline: '2026-03-05' })
  const open = period({ acquiredFrom: '2025-03-06', deadline: '2027-03-05' })
  const next = period({ acquiredFrom: '2026-03-06', inProgress: true, deadline: null })

  it('is the overdue one, then the one to take, then the one in progress', () => {
    expect(mainPeriod([open, next, late], today)).toEqual({ main: late, others: [open, next] })
    expect(mainPeriod([next, open], today).main).toBe(open)
    expect(mainPeriod([{ ...open, remainingDays: 0 }, next], today).main).toBe(next)
    expect(mainPeriod([], today)).toEqual({ main: undefined, others: [] })
  })

  it('knows a deadline that has passed only while there are days to take', () => {
    expect(isOverdue(late, today)).toBe(true)
    expect(isOverdue({ ...late, remainingDays: 0 }, today)).toBe(false)
    expect(isOverdue(next, today)).toBe(false)
  })

  it('adds the year to a deadline more than a year away when asked to', () => {
    const far = period({ deadline: '2028-09-01' })
    expect(deadlineNote(far, today)).toBe('para tirar até 1/set')
    expect(deadlineNote(far, today, { farYear: true })).toBe('para tirar até 01/09/2028')
    expect(deadlineNote(open, today, { farYear: true })).toBe('para tirar até 5/mar')
  })

  it('reminds of the best date only after it has passed', () => {
    expect(preferredNote(open, today)).toBeUndefined()
    expect(preferredNote({ ...open, preferredBy: '2026-11-01' }, today)).toBe('o ideal era tirar até 1/nov')
    expect(preferredNote({ ...late, preferredBy: '2025-11-01' }, today)).toBeUndefined()
  })
})
