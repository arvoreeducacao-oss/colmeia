import { interpolate } from '../../i18n/format.js'
import { addDays, weekday } from '../../ui/date.js'
import type { Board } from './api.js'
import { type BoardDate, barLook, type BoardItem as Item } from './calendar.js'
import { dayMonth } from './format.js'
import { phoneTimeOffMessages } from './phone-messages.js'
import { barsIn, type CalendarBar, type CalendarRow, daysNeeded } from './request-calendar.js'

const t = phoneTimeOffMessages.team

export const weekStart = (date: string) => addDays(date, -((weekday(date) + 6) % 7))

export function firstAndLast(name: string): string {
  const words = name.trim().split(/\s+/)
  return words.length < 3 ? words.join(' ') : `${words[0]} ${words.at(-1)}`
}

function labelOf(name: string, own: boolean, items: readonly Item[]): string {
  if (own) return items.every(({ status }) => status === 'pending') ? t.youAsked : t.you
  return firstAndLast(name)
}

function untilLabel(
  label: string,
  bars: readonly CalendarBar[],
  [item]: readonly Item[],
  days: number,
): string {
  const [bar] = bars
  if (!bar || !item || bars.length > 1 || bar.start > 0 || bar.start + bar.span === days) return label
  const long = interpolate(t.until, { name: label, date: dayMonth(item.endDate) })
  return daysNeeded(long) <= bar.span ? long : label
}

export function teamRows(
  board: Board,
  dates: readonly BoardDate[],
  { ownId, sayEnd = false }: { ownId?: string; sayEnd?: boolean } = {},
): CalendarRow[] {
  const first = dates[0]?.date ?? ''
  const last = dates.at(-1)?.date ?? ''
  return board.people
    .flatMap(({ id, name, items }) => {
      const shown = items.filter(({ startDate, endDate }) => startDate <= last && endDate >= first)
      if (shown.length === 0) return []
      const own = id === ownId
      const bars = barsIn(
        dates,
        shown.map((item) => ({ ...item, look: barLook(item) })),
      )
      const label = labelOf(name, own, shown)
      return [
        {
          id,
          label: sayEnd ? untilLabel(label, bars, shown, dates.length) : label,
          spoken: own ? t.you : name,
          bars,
        },
      ]
    })
    .toSorted((left, right) => firstStart(left) - firstStart(right))
}

const firstStart = ({ bars }: CalendarRow) => Math.min(...bars.map(({ start }) => start))
