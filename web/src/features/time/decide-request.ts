import { announceChange } from '../../api/use-resource.js'
import { interpolate } from '../../i18n/format.js'
import { haptic } from '../../phone/app-bridge.js'
import { type PhoneNotice, usePhoneNotice } from '../../phone/frame.js'
import { approveTimeOff, declineTimeOff, type PendingCard, TimeOffRequestError, undoTimeOff } from './api.js'
import { markDecided, markWaiting } from './decided-requests.js'
import { messages } from './messages.js'

const t = messages.timeOff.today

export type RequestAnswer =
  { type: 'approve'; dates?: { startDate: string; endDate: string } } | { type: 'decline'; reason?: string }

type Asked = Pick<PendingCard, 'id' | 'kind' | 'name'>

export type DecisionDeps = {
  notify: (notice: PhoneNotice) => void
  fetcher?: typeof fetch
}

export const firstName = (name: string) => name.split(' ')[0] ?? name

const notPending = (error: unknown) =>
  error instanceof TimeOffRequestError && error.failure.error === 'not_pending'

async function undoDecision(asked: Asked, { notify, fetcher }: DecisionDeps): Promise<void> {
  try {
    await undoTimeOff(asked.id, fetcher)
    markWaiting(asked.id)
    haptic('done')
  } catch (error) {
    const late = notPending(error)
    haptic(late ? 'tap' : 'wrong')
    notify(late ? { tone: 'idle', text: t.undoLate } : { tone: 'risk', text: t.undoFailed })
  }
  announceChange()
}

export async function decideRequest(asked: Asked, answer: RequestAnswer, deps: DecisionDeps): Promise<void> {
  const { notify, fetcher } = deps
  markDecided(asked.id)
  try {
    if (answer.type === 'approve') await approveTimeOff(asked.id, answer.dates, { undo: true }, fetcher)
    else {
      const reason = answer.reason?.trim()
      await declineTimeOff(asked.id, { ...(reason ? { reason } : {}), undo: true }, fetcher)
    }
  } catch (error) {
    haptic('wrong')
    if (notPending(error)) {
      notify({ tone: 'risk', text: t.alreadyDecided })
      announceChange()
      return
    }
    markWaiting(asked.id)
    notify({
      tone: 'risk',
      text: t.failed,
      action: { label: t.retry, run: () => void decideRequest(asked, answer, deps) },
    })
    return
  }
  haptic('done')
  announceChange()
  const done = answer.type === 'approve' ? t.approved : t.declined
  notify({
    tone: 'ok',
    text: interpolate(done[asked.kind], { name: firstName(asked.name) }),
    action: { label: t.undo, run: () => void undoDecision(asked, deps) },
  })
}

export function useDecideRequest() {
  const notify = usePhoneNotice()
  return (asked: Asked, answer: RequestAnswer) => void decideRequest(asked, answer, { notify })
}
