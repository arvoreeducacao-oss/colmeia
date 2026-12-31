import { Navigate } from 'react-router'
import { PhoneTrouble } from '../../phone/trouble.js'
import { usePhone } from '../../phone/use-phone.js'
import { useSession } from '../../session/session-context.js'
import { PageHeader } from '../../shell/page-header.js'
import { Bone } from '../../ui/bone.js'
import { addDays } from '../../ui/date.js'
import { type Board, loadBoard } from './api.js'
import { dayAndMonth, longRange, todayIn, weekdayName } from './format.js'
import { phoneTimeOffMessages } from './phone-messages.js'
import { calendarDays, DaysCalendar, windowOf } from './request-calendar.js'
import { teamRows, weekStart } from './team-window.js'
import { useReloadable } from './use-reloadable.js'

const t = phoneTimeOffMessages.calendar
const blocks = [0, 1, 2]
const shownDays = calendarDays * blocks.length

export function TeamCalendarView({ board, today, ownId }: { board: Board; today: string; ownId: string }) {
  const holidays = board.dates.filter(({ holiday }) => holiday)
  return (
    <div className="tq-weeks">
      {blocks.map((block) => {
        const first = addDays(board.from, block * calendarDays)
        const dates = windowOf(board.dates, first)
        if (!dates) return null
        const rows = teamRows(board, dates, { ownId })
        return (
          <section key={first} aria-labelledby={`tq-from-${first}`}>
            <h2 className="phn-group-title" id={`tq-from-${first}`}>
              {longRange(first, addDays(first, calendarDays - 1))}
            </h2>
            {rows.length > 0 ? (
              <div className="tq-days">
                <DaysCalendar dates={dates} rows={rows} today={today} />
              </div>
            ) : (
              <p className="tq-nobody">{t.nobody}</p>
            )}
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
  const board = useReloadable(() => loadBoard({ scope: 'mine', from: weekStart(today), days: shownDays }))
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
