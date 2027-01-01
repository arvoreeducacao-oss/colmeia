import { type FormEvent, useId, useState } from 'react'
import { interpolate } from '../../i18n/format.js'
import { haptic } from '../../phone/app-bridge.js'
import { Button } from '../../ui/button.js'
import { Dialog } from '../../ui/dialog.js'
import { HoldNote } from '../../ui/hold.js'
import { Textarea } from '../../ui/input.js'
import type { PendingCard } from './api.js'
import { firstName, type RequestAnswer, useDecideRequest } from './decide-request.js'
import { messages } from './messages.js'
import { decisions } from './pending.js'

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

export function RequestActions({ card, onDecided }: { card: PendingCard; onDecided?: () => void }) {
  const decide = useDecideRequest()
  const [declining, setDeclining] = useState(false)
  const name = firstName(card.name)
  const answer = (chosen: RequestAnswer) => {
    decide(card, chosen)
    onDecided?.()
  }
  return (
    <>
      <div className="tq-actions">
        {decisions(card).map((choice) => (
          <Button
            key={choice.label}
            sends
            variant={choice.primary ? 'primary' : 'default'}
            onClick={() => {
              if (choice.type === 'approve') return answer({ type: 'approve', dates: choice.dates })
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
            answer({ type: 'decline', reason })
          }}
        />
      </Dialog>
    </>
  )
}
