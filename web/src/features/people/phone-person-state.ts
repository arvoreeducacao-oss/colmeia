import type { Profile } from '../../../../src/profile/profile.js'
import { formatCalendarDate, interpolate, plural } from '../../i18n/format.js'
import type { Session } from '../../session/session.js'
import type { Status } from '../../ui/status-dot.js'
import { loadPlans, type PlanSummary, teamPlansPath } from '../development/api.js'
import { developmentMessages } from '../development/messages.js'
import type { CalendarItem, Contact } from '../leadership/api.js'
import { nextOf, talkTime } from '../leadership/team-summary.js'
import { teamCyclesPath } from '../reviews/performance-api.js'
import { latestOf, loadProbationList, type ProbationSummary } from '../reviews/probation-api.js'
import { situationOf } from '../reviews/probation-panel.js'
import type { PendingCard } from '../time/api.js'
import { rangeLabel } from '../time/format.js'
import { monthsBetween } from './format.js'
import { isForbidden, loadHistory, type PersonTimeOff } from './leader-load.js'
import { messages } from './messages.js'
import { phoneTeamMessages } from './phone-messages.js'
import { requestText } from './phone-team-state.js'
import type { MemberActions } from './team-actions.js'
import { trialRoute } from './team-routes.js'

const t = phoneTeamMessages.person

export type Line = {
  key: string
  title: string
  detail: string
  status?: Status | null
  to?: string
  card?: PendingCard
}

export function headline(person: Profile['person'], today: string): string {
  const home =
    person.startDate && !person.arriving && person.status !== 'offboarded' ? person.startDate : null
  return [person.positionTitle, home && interpolate(t.home, { tenure: shortTenure(home, today) })]
    .filter(Boolean)
    .join(', ')
}

function shortTenure(startDate: string, today: string): string {
  const { years, months, lessThanAMonth } = messages.person.tenure
  const total = monthsBetween(startDate, today)
  if (total === 0) return lessThanAMonth
  return total < 12 ? plural(total, months) : plural(Math.floor(total / 12), years)
}

const until = (template: string, date: string) => interpolate(template, { date: formatCalendarDate(date) })

export function waitingLines(
  personId: string,
  cards: readonly PendingCard[],
  actions: MemberActions | undefined,
  decides: boolean,
): Line[] {
  const lines: Line[] = []
  const { review, probation } = actions ?? {}
  if (decides && probation && probation.state !== 'running') {
    const overdue = probation.state === 'overdue'
    lines.push({
      key: 'trial',
      title: t.waiting.trial,
      detail: until(overdue ? t.waiting.overdue : t.waiting.until, probation.date),
      status: overdue ? 'risk' : null,
      to: trialRoute(personId),
    })
  }
  for (const card of cards) {
    lines.push({ key: card.id, title: requestText([card]), detail: requestWhen(card), card })
  }
  if (review) {
    const { cycleId, reviewId, signBy } = review
    lines.push({
      key: 'review',
      title: phoneTeamMessages.state.review,
      detail: until(t.waiting.until, signBy),
      to: `${teamCyclesPath}/${encodeURIComponent(cycleId)}?review=${encodeURIComponent(reviewId)}`,
    })
  }
  return lines
}

export function requestWhen({
  startDate,
  endDate,
  days,
}: {
  startDate: string
  endDate: string
  days: number
}): string {
  return interpolate(t.timeOff.request, {
    when: rangeLabel(startDate, endDate),
    days: plural(days, messages.leader.timeOff.days),
  })
}

export function timeOffLines({ periods, requests }: PersonTimeOff): (Line & { state?: string })[] {
  const text = messages.leader.timeOff
  return [
    ...periods.map(({ acquiredFrom, acquiredTo, deadline, remainingDays, estimated }) => {
      const line =
        deadline === null
          ? interpolate(t.timeOff.period, { date: formatCalendarDate(acquiredTo, 'long') })
          : interpolate(t.timeOff.balance, { date: formatCalendarDate(deadline, 'long') })
      return {
        key: acquiredFrom,
        title: plural(remainingDays, text.days),
        detail: estimated ? interpolate(t.timeOff.estimated, { line }) : line,
      }
    }),
    ...requests.map((request) => ({
      key: request.id,
      title: text.kinds[request.kind],
      detail: requestWhen(request),
      status: request.status === 'pending' ? ('warn' as const) : ('ok' as const),
      state: text.status[request.status],
    })),
  ]
}

export function talkLine(
  contact: Contact,
  calendar: readonly CalendarItem[] | null,
  now: Date,
): { title: string; detail: string; status: Status | null } {
  const next = nextOf(
    (calendar ?? []).filter(({ person }) => person.id === contact.person.id),
    now,
  )
  return {
    title: contact.daysWithout === null ? t.talks.never : plural(contact.daysWithout, t.talks.last),
    detail: next ? interpolate(t.talks.next, talkTime(next.startsAt, now)) : t.talks.noNext,
    status: contact.late ? 'risk' : null,
  }
}

export type Growth = {
  plans: readonly PlanSummary[] | null
  signed: number | null
  trial: ProbationSummary | null
}

const orHidden = <T>(load: Promise<T>): Promise<T | null> =>
  load.catch((error: unknown) => {
    if (isForbidden(error)) return null
    throw error
  })

export const loadGrowth =
  (personId: string, session: Session) =>
  async (signal: AbortSignal): Promise<Growth> => {
    const [plans, history, periods] = await Promise.all([
      orHidden(loadPlans(signal, 'team')),
      orHidden(loadHistory(personId, 'reviews', session)(signal)),
      orHidden(loadProbationList('all', session)(signal)),
    ])
    return {
      plans: plans?.filter(({ person }) => person?.id === personId) ?? null,
      signed: history?.events.length ?? null,
      trial: periods && latestOf(periods, personId),
    }
  }

export function planLine(plans: readonly PlanSummary[]): Line {
  const plan = plans.find(({ status }) => status !== 'closed') ?? plans[0]
  const line = { key: 'plan', title: t.growth.plan }
  if (!plan) return { ...line, detail: t.growth.noPlan, to: teamPlansPath }
  const waits = plan.status === 'to_approve' || plan.stalled !== null
  return {
    ...line,
    detail:
      plan.status === 'active'
        ? interpolate(t.growth.actions, { done: plan.actionsDone, total: plan.actionsTotal })
        : developmentMessages.status[plan.status],
    status: waits ? 'warn' : null,
    to: `${teamPlansPath}/plans/${encodeURIComponent(plan.id)}`,
  }
}

export function growthLines(personId: string, { plans, signed, trial }: Growth, waiting: boolean): Line[] {
  const lines: Line[] = []
  if (trial && !waiting) {
    const open = trial.status === 'open' && !trial.waitingDecision && !trial.overdue
    const { status, label } = situationOf(trial)
    lines.push({
      key: 'trial',
      title: t.growth.trial,
      detail: open ? interpolate(t.growth.trialDay, { day: trial.day, last: trial.lastDay }) : label,
      status: open ? null : status,
      to: trialRoute(personId),
    })
  }
  if (plans) lines.push(planLine(plans))
  if (signed !== null)
    lines.push({
      key: 'reviews',
      title: t.growth.reviews,
      detail: plural(signed, t.growth.signed),
      to: signed > 0 ? '?tab=journey' : undefined,
    })
  return lines
}
