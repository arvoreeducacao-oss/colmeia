import { CaretRight } from '@phosphor-icons/react'
import { Link } from 'react-router'
import type { Resource } from '../../api/use-resource.js'
import { plural } from '../../i18n/format.js'
import { Bone } from '../../ui/bone.js'
import { Button } from '../../ui/button.js'
import type { Board } from './api.js'
import { useDecidedRequests } from './decided-requests.js'
import { capital, listJoin, monthsBetween } from './format.js'
import { messages } from './messages.js'
import { phoneTimeOffMessages } from './phone-messages.js'
import { calendarDays, DaysCalendar } from './request-calendar.js'
import { teamTimeOffRoute } from './team-routes.js'
import { firstAndLast, teamRows } from './team-window.js'

const t = phoneTimeOffMessages.team
const mostRows = 4

export const teamCalendarRoute = '/me/time-off/calendar'

function NextRow({ to, title, detail }: { to: string; title: string; detail?: string }) {
  return (
    <Link className="phn-row tq-next" to={to}>
      <span className="phn-row-text">
        <span className="phn-row-title">{title}</span>
        {detail ? (
          <span className="phn-row-detail">
            <span className="phn-cut">{detail}</span>
          </span>
        ) : null}
      </span>
      <CaretRight className="phn-row-go" weight="bold" aria-hidden="true" />
    </Link>
  )
}

export function TeamDays({ board, today, ownId }: { board: Board; today: string; ownId: string }) {
  const dates = board.dates.slice(0, calendarDays)
  const rows = teamRows(board, dates, { ownId, sayEnd: true })
  if (rows.length === 0) return <p className="tq-nobody">{t.nobody}</p>
  const hidden = rows.length - mostRows
  return (
    <div className="tq-days">
      <DaysCalendar dates={dates} rows={rows.slice(0, mostRows)} today={today} />
      {hidden > 0 ? <p className="tq-more">{plural(hidden, t.more)}</p> : null}
    </div>
  )
}

export function LedTeam({ board, decided }: { board: Board; decided: ReadonlySet<string> }) {
  const waiting = board.pending.filter((card) => card.canDecide && !decided.has(card.id))
  if (waiting.length === 0) return <NextRow to={teamTimeOffRoute} title={t.led} />
  const names = [...new Set(waiting.map(({ name }) => firstAndLast(name)))]
  return <NextRow to={teamTimeOffRoute} title={plural(waiting.length, t.toDecide)} detail={listJoin(names)} />
}

export function TeamSection({
  board,
  today,
  leads,
  ownId,
  onRetry,
}: {
  board: Resource<Board>
  today: string
  leads: boolean
  ownId: string
  onRetry: () => void
}) {
  const decided = useDecidedRequests()
  const dates = board.status === 'ready' ? board.data.dates.slice(0, calendarDays) : []
  const [first, last] = [dates[0]?.date, dates.at(-1)?.date]
  return (
    <section className="phn-group" aria-labelledby="tq-team">
      <div className="tq-group-head">
        <h2 className="phn-group-title" id="tq-team">
          {messages.mine.team}
        </h2>
        {first && last ? <span>{capital(monthsBetween(first, last))}</span> : null}
      </div>
      {board.status === 'loading' ? (
        <div className="phn-bones" aria-hidden="true">
          <Bone className="tq-days-bone" />
        </div>
      ) : null}
      {board.status === 'error' ? (
        <div className="phn-partial" role="status">
          <span>{t.failed}</span>
          <Button variant="tertiary" onClick={onRetry}>
            {t.retry}
          </Button>
        </div>
      ) : null}
      {board.status === 'ready' ? (
        <>
          <TeamDays board={board.data} today={today} ownId={ownId} />
          {leads ? (
            <LedTeam board={board.data} decided={decided} />
          ) : (
            <NextRow to={teamCalendarRoute} title={t.calendar} />
          )}
        </>
      ) : null}
    </section>
  )
}
