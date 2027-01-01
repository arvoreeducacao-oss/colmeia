import { interpolate } from '../../i18n/format.js'
import { addMonths } from '../../ui/date.js'
import type { MyTimeOff } from './api.js'
import { dayMonth, numericDate } from './format.js'
import { messages } from './messages.js'

const t = messages.mine

export type Period = MyTimeOff['periods'][number]

const yearAfter = (date: string) => `${Number(date.slice(0, 4)) + 1}${date.slice(4)}`

export function deadlineNote(period: Period, today: string, { farYear = false } = {}): string {
  const spoken = (date: string) => (farYear && date >= yearAfter(today) ? numericDate(date) : dayMonth(date))
  if (period.inProgress) return interpolate(t.acquiring, { date: spoken(period.acquiredTo) })
  if (period.deadline === null) {
    return interpolate(t.period, {
      from: numericDate(period.acquiredFrom),
      to: numericDate(period.acquiredTo),
    })
  }
  if (period.deadline < today) return interpolate(t.overdue, { date: numericDate(period.deadline) })
  return interpolate(t.toTake, { date: spoken(period.deadline) })
}

export function preferredNote(period: Period, today: string): string | undefined {
  if (period.inProgress || period.remainingDays === 0 || isOverdue(period, today)) return undefined
  if (period.deadline === null || !period.preferredBy || period.preferredBy >= today) return undefined
  return interpolate(t.preferred, { date: dayMonth(period.preferredBy) })
}

export const isOverdue = (period: Period, today: string) =>
  !period.inProgress && period.remainingDays > 0 && period.deadline !== null && period.deadline < today

export function firstVacationOn(startDate: string | null, today: string): string | null {
  if (!startDate || startDate > today) return null
  const opens = addMonths(startDate, 12)
  return opens > today ? opens : null
}

export const periodNote = (period: Period, today: string): string =>
  [deadlineNote(period, today), preferredNote(period, today)].filter(Boolean).join(' · ')

export const hasEstimatedDays = (periods: readonly Period[]) =>
  periods.some((period) => period.estimated && period.remainingDays > 0)

export function balanceHelp(periods: readonly Period[]): string {
  const base = periods.some((period) => period.deadline !== null) ? t.balanceHelp : t.balanceHelpNoDeadline
  return periods.some((period) => period.estimated) ? `${base} ${t.balanceHelpEstimated}` : base
}

function urgency(period: Period, today: string): number {
  if (period.remainingDays === 0) return 3
  if (period.inProgress) return 2
  return isOverdue(period, today) ? 0 : 1
}

export function mainPeriod(
  periods: readonly Period[],
  today: string,
): { main: Period | undefined; others: Period[] } {
  const [main] = periods.toSorted(
    (left, right) =>
      urgency(left, today) - urgency(right, today) || left.acquiredFrom.localeCompare(right.acquiredFrom),
  )
  return { main, others: periods.filter((period) => period !== main) }
}
