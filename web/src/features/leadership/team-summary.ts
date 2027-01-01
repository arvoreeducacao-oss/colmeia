import { useCallback } from 'react'
import { useResource } from '../../api/use-resource.js'
import { interpolate } from '../../i18n/format.js'
import { useSession } from '../../session/session-context.js'
import { type CalendarItem, loadLeader } from './api.js'
import { messages } from './messages.js'
import { firstName, hourOf, longDay, relativeDay } from './view.js'

const t = messages.teamSummary
const day = 24 * 60 * 60 * 1000

export const nextOf = (calendar: readonly CalendarItem[], now: Date): CalendarItem | undefined =>
  calendar
    .filter(({ status, startsAt }) => status === 'scheduled' && new Date(startsAt) > now)
    .toSorted((left, right) => left.startsAt.localeCompare(right.startsAt))[0]

export function talkTime(startsAt: string, now: Date): { day: string; hour: string } {
  const today = relativeDay(startsAt, now) === relativeDay(now.toISOString(), now)
  const tomorrow =
    relativeDay(startsAt, new Date(now.getTime() + day)) === relativeDay(now.toISOString(), now)
  return { day: today ? t.today : tomorrow ? t.tomorrow : longDay(startsAt), hour: hourOf(startsAt) }
}

export function nextTalk(calendar: readonly CalendarItem[], now: Date): string {
  const next = nextOf(calendar, now)
  if (!next) return t.none
  return interpolate(t.next, { name: firstName(next.person), ...talkTime(next.startsAt, now) })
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
