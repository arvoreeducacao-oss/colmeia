import { useResource } from '../../api/use-resource.js'
import { type AskEntry, readItems, type TodayEntry, type TodayItem } from '../../app/phone-entries.js'
import { interpolate, plural } from '../../i18n/format.js'
import { leadsSomeone } from '../../session/session.js'
import { TimeOffIcon } from '../../ui/bar-icons.js'
import { type Board, loadBoard, loadMine, type MyTimeOff, type PendingCard } from './api.js'
import { askTimeOffRoute } from './asking.js'
import { useDecidedRequests } from './decided-requests.js'
import { dayMonth, rangeLabel, todayIn } from './format.js'
import { messages } from './messages.js'
import { teamRequestRoute } from './team-routes.js'
import { TodayRequest } from './today-request.js'

const t = messages.timeOff.today

const loadTeamRequests = loadBoard({ scope: 'mine' })

function detailOf(card: PendingCard): string {
  const when = rangeLabel(card.startDate, card.endDate)
  if (card.check.shortDays.length > 0) return interpolate(t.belowMinimum, { when })
  return interpolate(t.asked, { when, days: plural(card.days, messages.timeOff.calendar.days) })
}

export function requestItems(board: Board, decided: ReadonlySet<string> = new Set()): TodayItem[] {
  return board.pending
    .filter((card) => card.canDecide && !decided.has(card.id))
    .map((card) => ({
      id: `time-off-${card.id}`,
      title: interpolate(t.title[card.kind], { name: card.name }),
      detail: detailOf(card),
      to: teamRequestRoute(card.id),
      due: card.startDate,
      warn: card.check.shortDays.length > 0,
      person: { id: card.personId, name: card.name },
      lead: { topic: t.topic[card.kind], body: <TodayRequest card={card} board={board} /> },
    }))
}

export const teamRequestsToday: TodayEntry = {
  id: 'team-requests',
  section: 'decide',
  order: 1,
  visible: leadsSomeone,
  useItems: () => {
    const decided = useDecidedRequests()
    return readItems(useResource(loadTeamRequests, { live: true }), (board) => requestItems(board, decided))
  },
}

export function daysToTake(mine: MyTimeOff, today: string): string | undefined {
  const [next] = mine.periods
    .flatMap(({ remainingDays, deadline }) =>
      remainingDays > 0 && deadline !== null && deadline >= today ? [{ remainingDays, deadline }] : [],
    )
    .toSorted((left, right) => left.deadline.localeCompare(right.deadline))
  if (!next) return undefined
  const days = plural(next.remainingDays, messages.timeOff.remaining)
  return `${days} ${interpolate(messages.mine.toTake, { date: dayMonth(next.deadline) })}`
}

export const askTimeOff: AskEntry = {
  id: 'time-off',
  order: 1,
  icon: TimeOffIcon,
  label: messages.timeOff.ask,
  useTarget: () => {
    const mine = useResource(loadMine)
    if (mine.status === 'loading') return 'loading'
    if (mine.status === 'error') return { to: askTimeOffRoute }
    return { to: askTimeOffRoute, detail: daysToTake(mine.data, todayIn()) }
  },
}
