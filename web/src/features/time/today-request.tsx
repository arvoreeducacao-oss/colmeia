import { interpolate, plural } from '../../i18n/format.js'
import { Avatar } from '../../ui/avatar.js'
import { StatusDot } from '../../ui/status-dot.js'
import type { Board, PendingCard } from './api.js'
import { rangeLabel } from './format.js'
import { messages } from './messages.js'
import { cardLines } from './pending.js'
import { RequestActions } from './request-actions.js'
import { RequestCalendar } from './request-calendar.js'

const t = messages.timeOff.today

export function TodayRequest({ card, board }: { card: PendingCard; board: Board }) {
  return (
    <>
      <div className="tq-who">
        <Avatar name={card.name} personId={card.personId} size="lg" />
        <div>
          <h2 className="phn-lead-title phn-cut">{card.name}</h2>
          <p>
            {interpolate(t.asked, {
              when: rangeLabel(card.startDate, card.endDate),
              days: plural(card.days, messages.timeOff.calendar.days),
            })}
          </p>
        </div>
      </div>
      <RequestCalendar board={board} card={card} />
      <ul className="tq-lines">
        {cardLines(card).map((line) => (
          <li key={line.text}>
            <StatusDot status={line.tone} />
            <span>{line.text}</span>
          </li>
        ))}
      </ul>
      <RequestActions card={card} />
    </>
  )
}
