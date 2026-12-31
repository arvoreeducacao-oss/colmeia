import { useMemo } from 'react'
import { useResource } from '../../api/use-resource.js'
import { interpolate } from '../../i18n/format.js'
import { Bone } from '../../ui/bone.js'
import { addDays } from '../../ui/date.js'
import { type Board, loadBoard, type PendingCard } from './api.js'
import { type BarLook, type BoardDate, barLook, weekdayInitial } from './calendar.js'
import { firstName } from './decide-request.js'
import { dayMonth, dayNumber, rangeLabel } from './format.js'
import { messages } from './messages.js'

const t = messages.timeOff.today

export const calendarDays = 14
const mostPeople = 4

export type CalendarBar = { id: string; start: number; span: number; look: BarLook; when: string }
export type CalendarRow = { id: string; label: string; spoken: string; bars: CalendarBar[] }
export type RequestDays = { dates: BoardDate[]; rows: CalendarRow[] }

type Span = { id: string; startDate: string; endDate: string; look: BarLook }

export function windowOf(
  dates: readonly BoardDate[],
  first: string,
  length: number = calendarDays,
): BoardDate[] | null {
  const last = addDays(first, length - 1)
  const shown = dates.filter(({ date }) => date >= first && date <= last)
  return shown.length === length ? shown : null
}

export function barsIn(dates: readonly BoardDate[], spans: readonly Span[]): CalendarBar[] {
  const first = dates[0]?.date ?? ''
  const last = dates.at(-1)?.date ?? ''
  const indexOf = (date: string) => dates.findIndex((day) => day.date === date)
  return spans
    .filter(({ startDate, endDate }) => startDate <= last && endDate >= first)
    .map(({ id, startDate, endDate, look }) => {
      const start = startDate <= first ? 0 : indexOf(startDate)
      const end = endDate >= last ? dates.length - 1 : indexOf(endDate)
      return { id, start, span: end - start + 1, look, when: rangeLabel(startDate, endDate) }
    })
}

export function requestDays(board: Board, card: PendingCard): RequestDays | null {
  const dates = windowOf(board.dates, card.startDate)
  if (!dates) return null
  const people: CalendarRow[] = board.people
    .toSorted((left, right) => Number(right.id === card.personId) - Number(left.id === card.personId))
    .map(({ id, name, items }) => ({
      id,
      label: firstName(name),
      spoken: name,
      bars: barsIn(
        dates,
        items.map((item) => ({ ...item, look: barLook(item) })),
      ),
    }))
    .filter(({ bars }) => bars.length > 0)
    .slice(0, mostPeople)
  const { suggestion } = card
  const suggested: CalendarRow[] =
    suggestion && card.check.shortDays.length > 0
      ? [
          {
            id: 'suggestion',
            label: rangeLabel(suggestion.startDate, suggestion.endDate),
            spoken: t.suggestion,
            bars: barsIn(dates, [{ id: 'suggestion', look: 'pend', ...suggestion }]),
          },
        ]
      : []
  return { dates, rows: [...people, ...suggested.filter(({ bars }) => bars.length > 0)] }
}

type NamePlace = 'inside' | { side: 'after' | 'before'; column: string }

const narrowestDay = 22

export const daysNeeded = (label: string) => Math.ceil((label.length * 7 + 20) / narrowestDay)

export function namePlace({ label, bars }: CalendarRow, bar: CalendarBar, columns: number): NamePlace {
  const wanted = daysNeeded(label)
  if (bars.length > 1 || wanted <= bar.span) return 'inside'
  const after = bar.start + bar.span
  if (after + wanted <= columns) return { side: 'after', column: `${after + 1} / -1` }
  return bar.start >= wanted ? { side: 'before', column: `1 / ${bar.start + 1}` } : 'inside'
}

function Bar({
  row,
  bar,
  line,
  columns,
}: {
  row: CalendarRow
  bar: CalendarBar
  line: number
  columns: number
}) {
  const place = namePlace(row, bar, columns)
  return (
    <>
      <span
        className={`tq-bar is-${bar.look}`}
        style={{ gridColumn: `${bar.start + 1} / span ${bar.span}`, gridRow: line }}
      >
        {place === 'inside' ? row.label : null}
      </span>
      {place === 'inside' ? null : (
        <span className={`tq-bar-name is-${place.side}`} style={{ gridColumn: place.column, gridRow: line }}>
          {row.label}
        </span>
      )}
    </>
  )
}

export function DaysCalendar({
  dates,
  rows,
  today,
}: {
  dates: readonly BoardDate[]
  rows: readonly CalendarRow[]
  today?: string
}) {
  const ends = { from: dayMonth(dates[0]?.date ?? ''), to: dayMonth(dates.at(-1)?.date ?? '') }
  const people = rows
    .flatMap(({ spoken, bars }) =>
      bars.map(({ when }) => interpolate(t.calendarPerson, { name: spoken, when })),
    )
    .join('; ')
  return (
    <div className="tq-cal" role="img" aria-label={interpolate(t.calendar, { ...ends, people })}>
      {dates.map((day, index) =>
        day.rest ? (
          <i
            key={`rest-${day.date}`}
            className="tq-rest"
            style={{ gridColumn: index + 1, gridRow: `1 / span ${rows.length + 1}` }}
          />
        ) : null,
      )}
      {dates.map((day, index) => (
        <span
          key={day.date}
          className={['tq-day', day.rest ? 'is-rest' : '', day.date === today ? 'is-today' : '']
            .filter(Boolean)
            .join(' ')}
          style={{ gridColumn: index + 1, gridRow: 1 }}
        >
          <span>{weekdayInitial(day.date)}</span>
          <span>{dayNumber(day.date)}</span>
        </span>
      ))}
      {rows.flatMap((row, index) =>
        row.bars.map((bar) => (
          <Bar key={`${row.id}-${bar.id}`} row={row} bar={bar} line={index + 2} columns={dates.length} />
        )),
      )}
    </div>
  )
}

export function RequestCalendarView({ days }: { days: RequestDays }) {
  return <DaysCalendar dates={days.dates} rows={days.rows} />
}

function LaterCalendar({ card }: { card: PendingCard }) {
  const { startDate } = card
  const load = useMemo(() => loadBoard({ scope: 'mine', from: startDate, days: calendarDays }), [startDate])
  const resource = useResource(load)
  if (resource.status === 'loading') return <Bone className="tq-bone" />
  const days = resource.status === 'ready' ? requestDays(resource.data, card) : null
  return days ? <RequestCalendarView days={days} /> : null
}

export function RequestCalendar({ board, card }: { board: Board; card: PendingCard }) {
  const days = requestDays(board, card)
  return days ? <RequestCalendarView days={days} /> : <LaterCalendar card={card} />
}
