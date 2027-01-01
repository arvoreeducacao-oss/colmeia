import { type FormEvent, useId, useState } from 'react'
import { interpolate, plural } from '../../i18n/format.js'
import { haptic } from '../../phone/app-bridge.js'
import { Avatar } from '../../ui/avatar.js'
import { Button } from '../../ui/button.js'
import { Dialog } from '../../ui/dialog.js'
import { HoldNote } from '../../ui/hold.js'
import { Textarea } from '../../ui/input.js'
import { StatusDot } from '../../ui/status-dot.js'
import type { Board, PendingCard } from './api.js'
import { firstName, useDecideRequest } from './decide-request.js'
import { rangeLabel } from './format.js'
import { messages } from './messages.js'
import { cardLines, decisions } from './pending.js'
import { RequestCalendar } from './request-calendar.js'

const t = messages.timeOff.today
const longestReason = 500

export function DeclineForm({ name, onDecline }: { name: string; onDecline: (reason: string) => void }) {
  const [reason, setReason] = useState('')
  const id = useId()
  const submit = (event: FormEvent) => {
    event.preventDefault()
    onDecline(reason)
  }
  return (
    <form onSubmit={submit}>
      <label className="tq-label" htmlFor={id}>
        {t.reason}
      </label>
      <Textarea
        id={id}
        rows={4}
        maxLength={longestReason}
        value={reason}
        aria-describedby={`${id}-hint`}
        onChange={(event) => setReason(event.target.value)}
      />
      <p className="tq-hint" id={`${id}-hint`}>
        {interpolate(t.reasonHint, { name })}
      </p>
      <div className="phn-sheet-actions">
        <HoldNote />
        <Button type="submit" variant="primary" sends>
          {t.declineAction}
        </Button>
      </div>
    </form>
  )
}

export function TodayRequest({ card, board }: { card: PendingCard; board: Board }) {
  const decide = useDecideRequest()
  const [declining, setDeclining] = useState(false)
  const name = firstName(card.name)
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
      <div className="tq-actions">
        {decisions(card).map((choice) => (
          <Button
            key={choice.label}
            sends
            variant={choice.primary ? 'primary' : 'default'}
            onClick={() => {
              if (choice.type === 'approve') return decide(card, { type: 'approve', dates: choice.dates })
              haptic('tap')
              setDeclining(true)
            }}
          >
            {choice.label}
          </Button>
        ))}
      </div>
      <Dialog
        open={declining}
        onClose={() => setDeclining(false)}
        title={interpolate(t.declineTitle, { name })}
      >
        <DeclineForm
          name={name}
          onDecline={(reason) => {
            setDeclining(false)
            decide(card, { type: 'decline', reason })
          }}
        />
      </Dialog>
    </>
  )
}
