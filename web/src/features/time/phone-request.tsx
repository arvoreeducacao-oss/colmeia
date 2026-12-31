import { CaretRight } from '@phosphor-icons/react'
import { type ReactNode, useState } from 'react'
import { interpolate, plural } from '../../i18n/format.js'
import { haptic } from '../../phone/app-bridge.js'
import { usePhoneNotice } from '../../phone/frame.js'
import { Button } from '../../ui/button.js'
import { type Status, StatusDot } from '../../ui/status-dot.js'
import { cancelTimeOff, type TimeOffRequest } from './api.js'
import { dayAndMonth, daysBetween, longRange, rangeLabel, todayIn } from './format.js'
import { messages } from './messages.js'
import { phoneTimeOffMessages } from './phone-messages.js'

const t = phoneTimeOffMessages.requests

const tones: Record<TimeOffRequest['status'], Status> = {
  pending: 'warn',
  approved: 'ok',
  declined: 'risk',
  cancelled: 'idle',
}

export const kindLabel = (kind: TimeOffRequest['kind']) =>
  kind === 'vacation' ? messages.form.vacation : messages.form.dayOff

function withDays(when: string, { kind, startDate, endDate }: TimeOffRequest): string {
  if (kind === 'day_off' && startDate === endDate) return when
  const days = plural(daysBetween(startDate, endDate), messages.timeOff.remaining)
  return interpolate(t.days, { when, days })
}

function RequestStatus({ status }: { status: TimeOffRequest['status'] }) {
  return (
    <span className="tq-status">
      <StatusDot status={tones[status]} />
      {messages.mine.status[status]}
    </span>
  )
}

export function RequestRow({ request, onOpen }: { request: TimeOffRequest; onOpen: () => void }) {
  return (
    <li>
      <button type="button" className="phn-row tq-request" onClick={onOpen}>
        <span className="phn-row-text">
          <span className="phn-row-title">{kindLabel(request.kind)}</span>
          <span className="phn-row-detail">
            <span className="phn-cut">
              {withDays(rangeLabel(request.startDate, request.endDate), request)}
            </span>
          </span>
        </span>
        <RequestStatus status={request.status} />
        <CaretRight className="phn-row-go" weight="bold" aria-hidden="true" />
      </button>
    </li>
  )
}

const yesOrNo = (answer: boolean | null | undefined) =>
  answer === null || answer === undefined ? undefined : answer ? t.yes : t.no

function deciderOf(request: TimeOffRequest, leader: string | undefined): [string, string] | undefined {
  if (request.status === 'cancelled') return undefined
  if (request.status === 'pending') {
    return [t.fields.decides, leader ? interpolate(t.leader, { name: leader }) : t.yourLeader]
  }
  const name = request.decidedByName
  if (!name) return undefined
  return [t.fields.decided, name === leader ? interpolate(t.leader, { name }) : name]
}

export function requestFacts(
  request: TimeOffRequest,
  leader: string | undefined,
): { term: string; value: ReactNode }[] {
  const { fields } = t
  const oneDay = request.startDate === request.endDate
  const moved =
    request.requestedStartDate !== request.startDate || request.requestedEndDate !== request.endDate
  const decider = deciderOf(request, leader)
  const facts: [string, ReactNode | undefined][] = [
    [oneDay ? fields.day : fields.period, withDays(longRange(request.startDate, request.endDate), request)],
    [fields.asked, moved ? longRange(request.requestedStartDate, request.requestedEndDate) : undefined],
    [fields.status, <RequestStatus key="status" status={request.status} />],
    decider ?? ['', undefined],
    [
      fields.askedOn,
      request.requestedAt
        ? dayAndMonth(todayIn('America/Sao_Paulo', new Date(request.requestedAt)))
        : undefined,
    ],
    [fields.sell, yesOrNo(request.sellDays)],
    [fields.advance, yesOrNo(request.thirteenthAdvance)],
    [fields.reason, request.declineReason || undefined],
  ]
  return facts.flatMap(([term, value]) => (value === undefined ? [] : [{ term, value }]))
}

export function RequestDetail({
  request,
  leader,
  onCancelled,
  onAskAgain,
}: {
  request: TimeOffRequest
  leader: string | undefined
  onCancelled: () => void
  onAskAgain: () => void
}) {
  const notify = usePhoneNotice()
  const [cancelling, setCancelling] = useState(false)
  const [failed, setFailed] = useState(false)
  const cancel = async () => {
    setCancelling(true)
    setFailed(false)
    try {
      await cancelTimeOff(request.id)
    } catch {
      haptic('wrong')
      setFailed(true)
      setCancelling(false)
      return
    }
    haptic('done')
    notify({ tone: 'ok', text: t.cancelled })
    onCancelled()
  }
  return (
    <>
      <dl className="tq-facts">
        {requestFacts(request, leader).map(({ term, value }) => (
          <div key={term}>
            <dt>{term}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      {failed ? (
        <p className="tq-problem" role="alert">
          {t.cancelFailed}
        </p>
      ) : null}
      {request.status === 'pending' ? (
        <div className="phn-sheet-actions">
          <Button className="tq-cancel" disabled={cancelling} onClick={() => void cancel()}>
            {cancelling ? t.cancelling : messages.mine.cancel}
          </Button>
        </div>
      ) : null}
      {request.status === 'declined' ? (
        <div className="phn-sheet-actions">
          <Button variant="primary" onClick={onAskAgain}>
            {t.askAgain}
          </Button>
        </div>
      ) : null}
    </>
  )
}
