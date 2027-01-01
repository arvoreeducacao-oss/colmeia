import { Navigate } from 'react-router'
import { interpolate } from '../../i18n/format.js'
import { HelpSheet } from '../../phone/help-sheet.js'
import { PhoneTrouble } from '../../phone/trouble.js'
import { usePhone } from '../../phone/use-phone.js'
import { useSession } from '../../session/session-context.js'
import { PageHeader } from '../../shell/page-header.js'
import { Bone } from '../../ui/bone.js'
import { addDays } from '../../ui/date.js'
import { StatusDot } from '../../ui/status-dot.js'
import { type Board, loadBoard } from './api.js'
import { awayDays } from './calendar.js'
import { dayAndMonth, longRange, rangeLabel, todayIn, weekdayName } from './format.js'
import { messages } from './messages.js'
import { phoneTimeOffMessages } from './phone-messages.js'
import { calendarDays, DaysCalendar, windowOf } from './request-calendar.js'
import { teamRows, weekStart } from './team-window.js'
import { legendLooks } from './time-off-board.js'
import { useReloadable } from './use-reloadable.js'

const t = phoneTimeOffMessages.calendar
const blocks = [0, 1, 2]
export const teamCalendarDays = calendarDays * blocks.length

export function shortSpans(
  board: Board,
  dates: readonly { date: string }[],
): { from: string; to: string; present: number }[] {
  const away = awayDays(board.coverage, board.stats.teamSize, board.minimum)
  const spans: { from: string; to: string; present: number }[] = []
  for (const { date } of dates) {
    const day = away.get(date)
    if (!day?.low) continue
    const last = spans.at(-1)
    if (last && last.present === day.present && addDays(last.to, 1) === date) last.to = date
    else spans.push({ from: date, to: date, present: day.present })
  }
  return spans
}

function ShortDays({ board, dates }: { board: Board; dates: readonly { date: string }[] }) {
  const spans = shortSpans(board, dates)
  if (spans.length === 0) return null
  return (
    <ul className="tq-lines tq-short">
      {spans.map(({ from, to, present }) => (
        <li key={from}>
          <StatusDot status="warn" />
          <span>
            {`${rangeLabel(from, to)}, ${interpolate(messages.timeOff.calendar.belowMinimum, { count: present })}`}
          </span>
        </li>
      ))}
    </ul>
  )
}

function BarLegend({ board }: { board: Board }) {
  const looks = legendLooks(board)
  const shown = (['ok', 'pend', 'conf', 'off'] as const).filter((look) => looks.has(look))
  if (shown.length === 0) return null
  return (
    <HelpSheet label={t.legend}>
      <ul className="tq-legend">
        {shown.map((look) => (
          <li key={look}>
            <i className={`tq-bar is-${look}`} aria-hidden="true" />
            {messages.timeOff.legend[look]}
          </li>
        ))}
      </ul>
    </HelpSheet>
  )
}

export function TeamCalendarView({
  board,
  today,
  ownId,
  led = false,
}: {
  board: Board
  today: string
  ownId: string
  led?: boolean
}) {
  const holidays = board.dates.filter(({ holiday }) => holiday)
  return (
    <div className="tq-weeks">
      {blocks.map((block) => {
        const first = addDays(board.from, block * calendarDays)
        const dates = windowOf(board.dates, first)
        if (!dates) return null
        const rows = teamRows(board, dates, { ownId, sayEnd: led })
        return (
          <section key={first} aria-labelledby={`tq-from-${first}`}>
            <div className="phn-group-title">
              <h2 id={`tq-from-${first}`}>{longRange(first, addDays(first, calendarDays - 1))}</h2>
              {led && block === 0 ? <BarLegend board={board} /> : null}
            </div>
            {rows.length > 0 ? (
              <div className="tq-days">
                <DaysCalendar dates={dates} rows={rows} today={today} />
              </div>
            ) : (
              <p className="tq-nobody">{t.nobody}</p>
            )}
            {led ? <ShortDays board={board} dates={dates} /> : null}
          </section>
        )
      })}
      {holidays.length > 0 ? (
        <section aria-labelledby="tq-holidays">
          <h2 className="phn-group-title" id="tq-holidays">
            {t.holidays}
          </h2>
          <ul className="phn-rows">
            {holidays.map(({ date }) => (
              <li key={date}>
                <div className="phn-row">
                  <span className="phn-row-text">
                    <span className="phn-row-title">{dayAndMonth(date)}</span>
                    <span className="phn-row-detail">{weekdayName(date)}</span>
                  </span>
                </div>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  )
}

function CalendarBones() {
  return (
    <div role="status" aria-live="polite" aria-busy="true">
      <span className="e-visually-hidden">{t.loading}</span>
      <div className="phn-bones" aria-hidden="true">
        {blocks.map((block) => (
          <div key={block}>
            <span className="phn-group-title">
              <Bone width="168px" height={14} />
            </span>
            <Bone className="tq-days-bone" />
          </div>
        ))}
      </div>
    </div>
  )
}

function PhoneTeamCalendar() {
  const session = useSession()
  const today = todayIn()
  const board = useReloadable(() =>
    loadBoard({ scope: 'mine', from: weekStart(today), days: teamCalendarDays }),
  )
  const { resource } = board
  return (
    <>
      <PageHeader title={t.title} />
      {resource.status === 'loading' ? <CalendarBones /> : null}
      {resource.status === 'error' ? <PhoneTrouble {...t.failed} onRetry={board.reload} /> : null}
      {resource.status === 'ready' ? (
        <TeamCalendarView board={resource.data} today={today} ownId={session.person.id} />
      ) : null}
    </>
  )
}

export function TeamCalendarPage() {
  return usePhone() ? <PhoneTeamCalendar /> : <Navigate to="/me/time-off" replace />
}
