import { useResource } from '../../api/use-resource.js'
import { readItems, type TodayEntry, type TodayGreeting, type TodayItem } from '../../app/phone-entries.js'
import { interpolate, plural } from '../../i18n/format.js'
import { onJourney } from '../../session/session.js'
import { KindIcon } from '../learning/icons.js'
import { type JourneyView, loadJourney } from './api.js'
import { lessonHref } from './journey-page.js'
import { contentFacts } from './journey-tabs.js'
import { loadOwnJourney, type OwnJourney } from './journeys-api.js'
import { journeysMessages } from './journeys-messages.js'
import { dayNumber, ownGroups, ownTitle } from './journeys-view.js'
import { messages } from './messages.js'
import { checkinRoute, journeyRoute } from './phone-journey.js'
import { clock, localDate } from './view.js'

const t = messages.journey.phone
const mine = journeysMessages.mine

export function checkinItems({
  checkins,
  questions,
}: Pick<JourneyView, 'checkins' | 'questions'>): TodayItem[] {
  const text = plural(questions.length, t.questions)
  return checkins.map((checkin) => ({
    id: `checkin-${checkin.requestId}-${checkin.key}`,
    title: checkin.name,
    detail: text,
    to: checkinRoute(checkin),
    first: true,
    lead: { topic: t.waiting, tone: 'warn', title: checkin.name, text, action: t.answer },
  }))
}

export function greetingOf(own: OwnJourney, today: string): TodayGreeting | null {
  if (own.phase !== 'before' && own.phase !== 'first_days') return null
  const title = ownTitle(own, today)
  const ordinal = own.startDate ? mine.ordinals[dayNumber(own.startDate, today) - 1] : undefined
  const strong = own.phase === 'first_days' && ordinal ? interpolate(t.ordinalDay, { ordinal }) : ''
  return { text: strong ? title.slice(0, -strong.length) : title, strong }
}

function progress(own: OwnJourney, today: string): string {
  const total = own.contents.length
  const seen = own.contents.filter(({ state }) => state === 'done').length
  const day =
    own.phase === 'ninety_days' && own.startDate
      ? interpolate(t.day, { day: dayNumber(own.startDate, today) })
      : null
  const contents = total > 0 ? interpolate(plural(total, t.contentsSeen), { seen }) : null
  return [day, contents].filter(Boolean).join(', ') || t.whatComes
}

export function arrivalItems(own: OwnJourney, today: string): TodayItem[] {
  if (!own.phase) return []
  const { next, now } = ownGroups(own, today)
  return [
    {
      id: 'journey',
      title: mine.after,
      detail: progress(own, today),
      to: journeyRoute,
      covers: [...new Set(own.contents.map(({ trackId }) => `track-${trackId}`))],
    },
    ...[next, ...now].flatMap((content): TodayItem[] =>
      content && content.state !== 'done'
        ? [
            {
              id: `content-${content.trackId}-${content.lessonId}`,
              section: 'to_see',
              icon: <KindIcon kind={content.kind} />,
              title: content.title,
              detail: contentFacts(content).replaceAll(' · ', ', '),
              to: lessonHref(content),
            },
          ]
        : [],
    ),
    ...own.agenda
      .filter(({ startsAt }) => localDate(startsAt) === today)
      .map(
        ({ key, title, startsAt, host }): TodayItem => ({
          id: `agenda-${key}`,
          section: 'agenda',
          title,
          detail: host ? interpolate(mine.with, { name: host }) : '',
          at: { label: clock(startsAt) },
        }),
      ),
  ]
}

export const checkinsToday: TodayEntry = {
  id: 'checkins',
  section: 'own',
  order: 0,
  visible: onJourney,
  useItems: () => readItems(useResource(loadJourney, { live: true }), checkinItems),
}

export const arrivalToday: TodayEntry = {
  id: 'arrival',
  section: 'arrival',
  order: 1,
  visible: onJourney,
  useItems: () => {
    const own = useResource(loadOwnJourney, { live: true })
    const today = localDate(new Date())
    const read = readItems(own, (data) => arrivalItems(data, today))
    return read.status === 'ready' && own.status === 'ready'
      ? { ...read, greeting: greetingOf(own.data, today) }
      : read
  },
}
