import { useState } from 'react'
import { formatCalendarDate, interpolate, plural } from '../../i18n/format.js'
import { haptic } from '../../phone/app-bridge.js'
import { Button } from '../../ui/button.js'
import { Chip } from '../../ui/chip.js'
import { Dialog } from '../../ui/dialog.js'
import { QuestionIcon } from '../../ui/icons.js'
import { StatusDot } from '../../ui/status-dot.js'
import type { MyTimeOff } from './api.js'
import {
  balanceHelp,
  deadlineNote,
  firstVacationOn,
  isOverdue,
  mainPeriod,
  type Period,
  preferredNote,
} from './balance.js'
import { messages } from './messages.js'
import { phoneTimeOffMessages } from './phone-messages.js'

const t = phoneTimeOffMessages
const mostTicks = 40

const daysOf = (period: Period) => plural(period.remainingDays, messages.timeOff.remaining)

function Ticks({ period }: { period: Period }) {
  const total = period.entitledDays
  if (!Number.isInteger(total) || total < 1 || total > mostTicks) return null
  const used = Math.min(total, Math.max(0, total - period.remainingDays))
  const counts = { used: plural(used, t.used), left: plural(total - used, t.toTake) }
  return (
    <>
      <div className="tq-ticks" role="img" aria-label={interpolate(t.ticks, { total, ...counts })}>
        {Array.from({ length: total }, (_, index) => index).map((index) => (
          <i key={index} className={index < used ? 'is-used' : undefined} />
        ))}
      </div>
      <p className="tq-ticks-ends" aria-hidden="true">
        <span>{counts.used}</span>
        <span>{counts.left}</span>
      </p>
    </>
  )
}

function Estimated({ period }: { period: Period }) {
  return period.estimated ? <Chip outlined>{messages.timeOff.estimated}</Chip> : null
}

export function BalanceCard({
  mine,
  today,
  startDate = null,
  onAsk,
}: {
  mine: MyTimeOff
  today: string
  startDate?: string | null
  onAsk: () => void
}) {
  const [explaining, setExplaining] = useState(false)
  const { main, others } = mainPeriod(mine.periods, today)
  const preferred = main && preferredNote(main, today)
  const first = !main || main.inProgress ? firstVacationOn(startDate, today) : null
  const opens = first ? (
    <p className="tq-balance-note">
      {interpolate(t.firstYear.opens, { date: formatCalendarDate(first, 'long') })}
    </p>
  ) : null
  return (
    <section className="phn-lead tq-balance" aria-label={messages.mine.balance}>
      {main ? (
        <>
          <p className="tq-balance-main">
            <b>{daysOf(main)}</b>
            <span>
              {isOverdue(main, today) ? <StatusDot status="risk" /> : null}
              {deadlineNote(main, today, { farYear: true })}
            </span>
            <Estimated period={main} />
          </p>
          {first ? null : <Ticks period={main} />}
          {preferred ? <p className="tq-balance-note">{preferred}</p> : null}
          {opens}
        </>
      ) : opens ? (
        <>
          <p className="tq-balance-main">
            <b>{t.firstYear.days}</b>
            <span>{t.firstYear.now}</span>
          </p>
          {opens}
        </>
      ) : (
        <p className="tq-balance-none">{messages.mine.noBalance}</p>
      )}
      <Button variant="primary" onClick={onAsk}>
        {messages.timeOff.ask}
      </Button>
      {main ? (
        <div className="tq-balance-more">
          {others.length > 0 ? (
            <ul>
              {others.map((period) => (
                <li key={period.acquiredFrom}>
                  <b>{daysOf(period)}</b> <span>{deadlineNote(period, today, { farYear: true })}</span>{' '}
                  <Estimated period={period} />
                </li>
              ))}
            </ul>
          ) : (
            <span className="tq-balance-why" aria-hidden="true">
              {messages.mine.balanceHelpLabel}
            </span>
          )}
          <button
            type="button"
            className="tq-balance-help"
            aria-label={messages.mine.balanceHelpLabel}
            onClick={() => {
              haptic('tap')
              setExplaining(true)
            }}
          >
            <QuestionIcon weight="bold" aria-hidden="true" />
          </button>
        </div>
      ) : null}
      <Dialog open={explaining} onClose={() => setExplaining(false)} title={messages.mine.balanceHelpLabel}>
        <div className="tq-help">
          {balanceHelp(mine.periods)
            .split(/(?<=\.)\s+/)
            .map((sentence) => (
              <p key={sentence} className="phn-sheet-text">
                {sentence}
              </p>
            ))}
        </div>
      </Dialog>
    </section>
  )
}
