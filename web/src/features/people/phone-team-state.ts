import type { MyTeam, TeamMember } from '../../../../src/profile/team.js'
import { formatCalendarDate, interpolate, plural } from '../../i18n/format.js'
import type { Status } from '../../ui/status-dot.js'
import type { Contact } from '../leadership/api.js'
import type { Board, PendingCard } from '../time/api.js'
import { memberState } from './my-team-page.js'
import { phoneTeamMessages } from './phone-messages.js'
import type { MemberActions } from './team-actions.js'

const t = phoneTeamMessages.state

export type MemberLine = { status: Status | null; text: string }

type Away = Board['people'][number]['items'][number]

export function awayNow(board: Board | null, personId: string, today: string): Away | undefined {
  return board?.people
    .find(({ id }) => id === personId)
    ?.items.find(
      ({ status, startDate, endDate }) => status === 'approved' && startDate <= today && today <= endDate,
    )
}

export function requestText(cards: readonly PendingCard[]): string {
  const [first] = cards
  return first && cards.length === 1
    ? t.request[first.kind]
    : interpolate(t.requests, { count: cards.length })
}

export function awayText(away: Away): string {
  if (away.kind === 'day_off' && away.startDate === away.endDate) return t.awayToday
  return interpolate(t.away[away.kind], { date: formatCalendarDate(away.endDate) })
}

export function memberLine(
  member: TeamMember,
  {
    actions,
    board,
    contact,
    today,
  }: { actions?: MemberActions; board: Board | null; contact?: Contact; today: string },
): MemberLine {
  const cards = board?.pending.filter(({ personId, canDecide }) => canDecide && personId === member.id) ?? []
  const away = awayNow(board, member.id, today)
  const probation = actions?.probation
  const until = (template: string, date: string) => interpolate(template, { date: formatCalendarDate(date) })
  const waiting: MemberLine[] = []
  if (probation?.state === 'overdue') waiting.push({ status: 'risk', text: until(t.overdue, probation.date) })
  if (cards.length > 0) waiting.push({ status: 'warn', text: requestText(cards) })
  if (actions?.review) waiting.push({ status: 'warn', text: t.review })
  if (probation?.state === 'waiting') waiting.push({ status: 'warn', text: until(t.waiting, probation.date) })
  const [first] = waiting
  if (first && waiting.length > 1)
    return { ...first, text: interpolate(t.more, { text: first.text, count: waiting.length - 1 }) }
  if (first) return first
  if (away) return { status: 'info', text: awayText(away) }
  if (member.group !== 'active') return { status: 'idle', text: memberState(member, today) }
  if (contact?.late && contact.daysWithout !== null)
    return { status: 'risk', text: plural(contact.daysWithout, t.quiet) }
  if (probation) return { status: 'idle', text: until(t.running, probation.date) }
  if (member.status === 'onboarding') return { status: 'idle', text: memberState(member, today) }
  return { status: null, text: member.positionTitle ?? memberState(member, today) }
}

export function whoIsOut(team: MyTeam, board: Board | null, today: string): string {
  const members = team.sections.flatMap(({ people }) => people)
  const away = members.map((member) => awayNow(board, member.id, today))
  const out = members.filter((member, index) => away[index] || member.group === 'on_leave').length
  const onVacation = away.filter((item) => item?.kind === 'vacation').length
  const text = phoneTeamMessages.summary
  if (out === 0) return text.everyone
  return interpolate(out === onVacation ? text.vacation : text.out, { count: out })
}

export function presentMembers(team: MyTeam): TeamMember[] {
  return team.sections.flatMap(({ people }) => people).filter(({ group }) => group !== 'arriving')
}
