import { useMemo } from 'react'
import { useResource } from '../../api/use-resource.js'
import { readItems, type TodayEntry, type TodayItem } from '../../app/phone-entries.js'
import { formatCalendarDate, interpolate } from '../../i18n/format.js'
import { leadsSomeone } from '../../session/session.js'
import { useSession } from '../../session/session-context.js'
import { trialRoute } from '../people/team-routes.js'
import {
  loadReviewsToSign,
  loadSelfReviews,
  type ReviewToSign,
  type SelfReview,
  teamCyclesPath,
} from './performance-api.js'
import { performanceMessages } from './performance-messages.js'
import { loadProbationList, type ProbationSummary } from './probation-api.js'
import { probationMessages } from './probation-messages.js'
import { selfRoute } from './review-routes.js'
import { pendingSelfReviews } from './self-review-pending.js'

const own = performanceMessages.today.own
const sign = performanceMessages.today.sign
const trial = probationMessages.today

const nameOf = (person: { name: string; preferredName: string | null }) => person.preferredName ?? person.name

export function selfReviewItems(reviews: readonly SelfReview[]): TodayItem[] {
  return pendingSelfReviews(reviews).map(({ id, cycle, suggestion }) => {
    const date = formatCalendarDate(cycle.signBy)
    const due = interpolate(own.due, { date })
    return {
      id: `self-review-${id}`,
      title: own.title,
      detail: interpolate(own.detail, { cycle: cycle.name, date }),
      to: selfRoute(id),
      due: cycle.signBy,
      lead: {
        topic: own.topic,
        tone: 'warn',
        title: cycle.name,
        text: suggestion ? `${due} ${own.draft}` : due,
        action: own.action,
      },
    }
  })
}

export function reviewToSignItems(waiting: readonly ReviewToSign[]): TodayItem[] {
  return waiting.flatMap(({ cycleId, cycleName, signBy, row }) => {
    if (!row.person) return []
    const name = nameOf(row.person)
    const date = formatCalendarDate(signBy)
    return [
      {
        id: `review-${row.id}`,
        title: interpolate(sign.title, { name }),
        detail: interpolate(sign.due, { date }),
        to: `${teamCyclesPath}/${encodeURIComponent(cycleId)}?review=${encodeURIComponent(row.id)}`,
        due: signBy,
        person: { id: row.person.id, name: row.person.name },
        lead: {
          topic: sign.topic,
          title: name,
          text: interpolate(sign.text, { cycle: cycleName, date }),
          action: sign.action,
        },
      },
    ]
  })
}

export function probationItems(periods: readonly ProbationSummary[], leaderId: string): TodayItem[] {
  return periods.flatMap(({ id, person, leader, current, waitingDecision }) => {
    if (!waitingDecision || !person || !current || leader?.id !== leaderId) return []
    const name = nameOf(person)
    const date = formatCalendarDate(current.dueOn)
    return [
      {
        id: `probation-${id}`,
        title: interpolate(trial.title, { name }),
        detail: interpolate(trial.due, { date }),
        to: trialRoute(person.id),
        due: current.dueOn,
        person: { id: person.id, name: person.name },
        lead: {
          topic: trial.topic,
          title: name,
          text: interpolate(trial.text, { name, date }),
          action: trial.action,
        },
      },
    ]
  })
}

export const selfReviewToday: TodayEntry = {
  id: 'self-review',
  section: 'own',
  order: 1,
  useItems: () => readItems(useResource(loadSelfReviews, { live: true }), selfReviewItems),
}

export const reviewsToSignToday: TodayEntry = {
  id: 'reviews-to-sign',
  section: 'decide',
  order: 2,
  visible: leadsSomeone,
  useItems: () => readItems(useResource(loadReviewsToSign, { live: true }), reviewToSignItems),
}

export const probationToday: TodayEntry = {
  id: 'probation',
  section: 'decide',
  order: 3,
  visible: leadsSomeone,
  useItems: () => {
    const session = useSession()
    const load = useMemo(() => loadProbationList('open', session, 'team'), [session])
    return readItems(useResource(load, { live: true }), (periods) =>
      probationItems(periods, session.person.id),
    )
  },
}
