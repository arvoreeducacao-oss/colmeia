import type { TodayGreeting, TodayItem, TodayRead, TodaySection } from '../app/phone-entries.js'
import { interpolate, plural } from '../i18n/format.js'
import { addDays } from '../ui/date.js'
import { phoneMessages } from './messages.js'

export type SectionRead = { section: TodaySection; read: TodayRead }

export type GroupId = 'today' | 'week' | 'later' | 'own'

export type Today = {
  status: 'loading' | 'ready' | 'error'
  lead: { item: TodayItem; urgent: boolean; deciding: boolean } | null
  groups: { id: GroupId; items: TodayItem[] }[]
  greeting: TodayGreeting | null
  toSee: TodayItem[]
  agenda: TodayItem[]
  arrival: TodayItem[]
  office: TodayItem[]
  peopleOps: TodayItem[]
  toDecide: number
  waiting: number
  dueToday: number
  dueThisWeek: number
  failed: boolean
  retry: () => void
}

const weekDays = 7

function byDue(left: TodayItem, right: TodayItem): number {
  if (left.first !== right.first) return left.first ? -1 : 1
  if (left.due === right.due) return 0
  if (!left.due) return 1
  if (!right.due) return -1
  return left.due.localeCompare(right.due)
}

function urgencyOf(item: TodayItem, today: string): Exclude<GroupId, 'own'> {
  if (!item.due) return 'later'
  if (item.due <= today) return 'today'
  return item.due <= addDays(today, weekDays) ? 'week' : 'later'
}

const waitingSections: readonly TodaySection[] = ['decide', 'own', 'arrival']

function statusOf(reads: readonly SectionRead[], patient: boolean): Today['status'] {
  const count = (status: TodayRead['status']) => reads.filter(({ read }) => read.status === status).length
  if (reads.length > 0 && count('error') === reads.length) return 'error'
  if (count('loading') > 0 && (patient || count('ready') === 0)) return 'loading'
  return 'ready'
}

export function arrangeToday(reads: readonly SectionRead[], today: string, patient = true): Today {
  const read = reads.flatMap(({ section, read: entry }) =>
    entry.status === 'ready' ? entry.items.map((item) => ({ section: item.section ?? section, item })) : [],
  )
  const covered = new Set(read.flatMap(({ item }) => item.covers ?? []))
  const itemsIn = (section: TodaySection) =>
    read.filter((entry) => entry.section === section && !covered.has(entry.item.id)).map(({ item }) => item)
  const failures = reads.flatMap(({ read: entry }) => (entry.status === 'error' ? [entry] : []))
  const greetings = reads.flatMap(({ read: entry }) =>
    entry.status === 'ready' ? (entry.greeting ?? []) : [],
  )
  const decide = itemsIn('decide').toSorted(byDue)
  const own = itemsIn('own').toSorted(byDue)
  const first = decide[0] ?? own.find((item) => item.lead)
  const lead = first?.lead ? first : undefined
  const rest = (items: readonly TodayItem[]) => items.filter((item) => item !== lead)

  const groups: Today['groups'] = (['today', 'week', 'later'] as const).map((id) => ({
    id,
    items: rest(decide).filter((item) => urgencyOf(item, today) === id),
  }))
  groups.push({ id: 'own', items: rest(own) })

  return {
    status: statusOf(
      reads.filter(({ section }) => waitingSections.includes(section)),
      patient,
    ),
    lead: lead
      ? { item: lead, urgent: urgencyOf(lead, today) === 'today', deciding: decide.includes(lead) }
      : null,
    groups: groups.filter((group) => group.items.length > 0),
    greeting: greetings[0] ?? null,
    toSee: itemsIn('to_see'),
    agenda: itemsIn('agenda'),
    arrival: itemsIn('arrival'),
    office: itemsIn('office'),
    peopleOps: itemsIn('people_ops'),
    toDecide: decide.length,
    waiting: decide.length + own.length,
    dueToday: decide.filter((item) => urgencyOf(item, today) === 'today').length,
    dueThisWeek: own.filter((item) => urgencyOf(item, today) !== 'later').length,
    failed: failures.length > 0,
    retry: () => {
      for (const failure of failures) failure.retry?.()
    },
  }
}

export function summaryOf(today: Today, leads: boolean): { before?: string; strong?: string; rest: string } {
  const text = phoneMessages.today
  if (today.toDecide > 0) {
    return {
      strong: plural(today.toDecide, text.toDecide),
      rest: `, ${plural(today.dueToday, text.dueToday)}.`,
    }
  }
  if (today.greeting) return { before: today.greeting.text, strong: today.greeting.strong, rest: '.' }
  if (today.waiting > 0) {
    return {
      strong: plural(today.waiting, text.waiting),
      rest: `, ${plural(today.dueThisWeek, text.dueThisWeek)}.`,
    }
  }
  return { rest: leads ? text.nothingToDecide : text.nothing }
}

export function topicOf(lead: NonNullable<Today['lead']>): string {
  const topic = lead.item.lead?.topic ?? ''
  if (!lead.deciding) return topic
  return interpolate(lead.urgent ? phoneMessages.today.mostUrgent : phoneMessages.today.now, { topic })
}
