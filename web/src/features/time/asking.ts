import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router'
import { holidaysBetween } from '../../../../src/time/holidays.js'
import { calendarDays, cltIssues, type DateRange, overlaps } from '../../../../src/time/time-off/rules.js'
import { addDays } from '../../ui/date.js'
import {
  askTimeOff,
  type MyTimeOff,
  type TimeOffFailure,
  type TimeOffKind,
  TimeOffRequestError,
} from './api.js'
import { messages } from './messages.js'
import { phoneTimeOffMessages } from './phone-messages.js'

export const askTimeOffRoute = '/me/time-off?ask=1'

export function useAsking(): [boolean, (asking: boolean) => void] {
  const [asking, setAsking] = useState(false)
  const [params, setParams] = useSearchParams()
  const called = params.has('ask')
  useEffect(() => {
    if (!called) return
    setAsking(true)
    setParams(
      (current) => {
        current.delete('ask')
        return current
      },
      { replace: true },
    )
  }, [called, setParams])
  return [asking, setAsking]
}

export type AskFailure = TimeOffFailure | 'unreachable'

export function useAskTimeOff(onSent: () => void) {
  const [sending, setSending] = useState(false)
  const [failure, setFailure] = useState<AskFailure | null>(null)
  const send = async (input: Parameters<typeof askTimeOff>[0]): Promise<boolean> => {
    setSending(true)
    setFailure(null)
    try {
      await askTimeOff(input)
      onSent()
      return true
    } catch (error) {
      setFailure(error instanceof TimeOffRequestError ? error.failure : 'unreachable')
      return false
    } finally {
      setSending(false)
    }
  }
  return { sending, failure, send }
}

const longestVacation = 30

const waitingVacation = (mine: MyTimeOff, today: string) =>
  mine.requests.filter(
    ({ kind, status, startDate }) => kind === 'vacation' && status === 'pending' && startDate >= today,
  )

export type AskCheck = { days: number; problem?: string; left?: number; others?: boolean }

export function checkAsk(kind: TimeOffKind, range: DateRange, mine: MyTimeOff, today: string): AskCheck {
  const days = calendarDays(range)
  const taken = mine.requests.some(
    (request) => (request.status === 'pending' || request.status === 'approved') && overlaps(request, range),
  )
  if (taken) return { days, problem: messages.form.errors.overlap }
  if (kind === 'day_off') return { days }
  if (days > longestVacation) return { days, problem: phoneTimeOffMessages.ask.tooLong }
  const [issue] = cltIssues(kind, range, holidaysBetween(range.startDate, addDays(range.endDate, 2)))
  if (issue) return { days, problem: messages.timeOff.cltIssues[issue] }
  if (mine.periods.length === 0 || mine.periods.some((period) => period.estimated)) return { days }
  const waiting = waitingVacation(mine, today)
  const balance = mine.periods.reduce((sum, period) => sum + period.remainingDays, 0)
  const left = Math.max(0, balance - waiting.reduce((sum, request) => sum + calendarDays(request), 0)) - days
  if (left < 0) return { days, problem: messages.form.errors.no_balance }
  return { days, left, others: waiting.length > 0 }
}
