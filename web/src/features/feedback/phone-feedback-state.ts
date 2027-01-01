import { ApiError } from '../../api/fetch-json.js'
import { interpolate, normalize } from '../../i18n/format.js'
import type { PhoneNotice } from '../../phone/frame.js'
import type { Status } from '../../ui/status-dot.js'
import type { FeedbackItem, Mine, OpenItem, PersonBrief } from './api.js'
import { feedbackMessages as t } from './messages.js'
import type { StartMode } from './start-dialog.js'
import { capitalized, dayText, excerpt, firstName, type Tab, whenText } from './view.js'

export type ItemLine = { person: PersonBrief; title: string; from: string | null; text: string; day: string }

export function itemLine(item: FeedbackItem, tab: Tab, viewerId: string, now?: Date): ItemLine {
  const shared = { text: excerpt(item), day: dayText(item.at, now), from: null }
  if (tab === 'received')
    return {
      ...shared,
      person: item.giver,
      title: interpolate(t.item.crumbFrom, { name: item.giver.name }),
    }
  if (tab === 'given')
    return {
      ...shared,
      person: item.receiver,
      title: interpolate(t.item.crumbTo, { name: item.receiver.name }),
    }
  const from =
    item.giver.id === viewerId ? t.fromYou : interpolate(t.from, { name: firstName(item.giver.name) })
  return {
    ...shared,
    person: item.receiver,
    title: item.receiver.name,
    from: `${from}, ${t.where[item.where]}`,
  }
}

export function originLine(item: FeedbackItem, tab: Tab, viewerId: string, now?: Date): string {
  const about = item.topic ? `, ${interpolate(t.phone.about, { topic: item.topic })}` : ''
  const when = `${whenText(item, now)}${about}`
  if (tab !== 'team') return capitalized(when)
  const from = item.giver.id === viewerId ? t.fromYou : interpolate(t.from, { name: item.giver.name })
  return capitalized(`${from}, ${when}`)
}

const openStatus: Record<OpenItem['status'], Status> = {
  pending: 'idle',
  asked: 'person',
  unreachable: 'warn',
}

export type OpenLine = {
  person: PersonBrief
  title: string
  detail: string
  topic: string | null
  status: Status
}

export function openLine(item: OpenItem, viewerId: string): OpenLine {
  const giving = item.giver.id === viewerId
  const person = giving ? item.receiver : item.giver
  return {
    person,
    title: interpolate(giving ? t.open.giving : t.open.asked, { name: person.name }),
    detail: capitalized(t.open.status[item.status]),
    topic: item.topic ? capitalized(interpolate(t.phone.about, { topic: item.topic })) : null,
    status: openStatus[item.status],
  }
}

export const isLate = (error: unknown) =>
  error instanceof ApiError && (error.status === 409 || error.status === 404)

export function finalReaders(item: Pick<FeedbackItem, 'receiver' | 'leader'>): string {
  const receiver = firstName(item.receiver.name)
  return capitalized(interpolate(item.leader ? t.phone.final : t.phone.finalAlone, { receiver }))
}

export function arrival(item: Pick<FeedbackItem, 'receiver' | 'source'>): string {
  return interpolate(t.phone.arrives[item.source], { receiver: firstName(item.receiver.name) })
}

export function startNotice(
  mine: Pick<Mine, 'open'>,
  mode: StartMode,
  person: PersonBrief,
  viewerId: string,
): PhoneNotice {
  const other = (item: OpenItem) => (mode === 'ask' ? item.giver : item.receiver).id
  const own = (item: OpenItem) => (mode === 'ask' ? item.receiver : item.giver).id
  const status = mine.open.find((item) => other(item) === person.id && own(item) === viewerId)?.status
  const name = firstName(person.name)
  const sent = t.phone.sent
  if (status === 'unreachable')
    return {
      tone: 'warn',
      text: mode === 'ask' ? interpolate(sent.unreachable, { name }) : sent.selfUnreachable,
    }
  if (mode === 'offer') return { tone: 'ok', text: sent.offer }
  return { tone: 'ok', text: interpolate(status === 'pending' ? sent.askPending : sent.ask, { name }) }
}

export function groupPeople(
  people: readonly PersonBrief[],
  nearIds: ReadonlySet<string>,
  query: string,
): { near: PersonBrief[]; others: PersonBrief[] } {
  const wanted = normalize(query.trim())
  const found = people.filter(({ name }) => normalize(name).includes(wanted))
  return {
    near: found.filter(({ id }) => nearIds.has(id)),
    others: found.filter(({ id }) => !nearIds.has(id)),
  }
}
