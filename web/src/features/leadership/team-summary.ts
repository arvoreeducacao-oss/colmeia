import { useCallback } from 'react'
import { useResource } from '../../api/use-resource.js'
import { interpolate } from '../../i18n/format.js'
import { useSession } from '../../session/session-context.js'
import { type CalendarItem, loadLeader } from './api.js'
import { messages } from './messages.js'
import { firstName, hourOf, longDay, relativeDay } from './view.js'

const t = messages.teamSummary
const day = 24 * 60 * 60 * 1000

export function nextTalk(calendar: readonly CalendarItem[], now: Date): string {
  const next = calendar
    .filter(({ status, startsAt }) => status === 'scheduled' && new Date(startsAt) > now)
    .toSorted((left, right) => left.startsAt.localeCompare(right.startsAt))[0]
  if (!next) return t.none
  const today = relativeDay(next.startsAt, now) === relativeDay(now.toISOString(), now)
  const tomorrow =
    relativeDay(next.startsAt, new Date(now.getTime() + day)) === relativeDay(now.toISOString(), now)
  return interpolate(t.next, {
    name: firstName(next.person),
    day: today ? t.today : tomorrow ? t.tomorrow : longDay(next.startsAt),
    hour: hourOf(next.startsAt),
  })
}

export function useTeamTalksSummary(): string | null | undefined {
  const { person } = useSession()
  const load = useCallback(
    (signal: AbortSignal) => loadLeader(person.id, '15d', person.id, signal),
    [person.id],
  )
  const resource = useResource(load)
  if (resource.status !== 'ready') return resource.status === 'error' ? null : undefined
  return resource.data.calendar && nextTalk(resource.data.calendar, new Date())
}
