import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router'
import { useResource } from '../../api/use-resource.js'
import { interpolate, plural } from '../../i18n/format.js'
import { haptic } from '../../phone/app-bridge.js'
import { useBarTitle } from '../../phone/bar-title.js'
import { PhoneEmpty } from '../../phone/empty.js'
import { useGoBack } from '../../phone/go-back.js'
import { HelpSheet } from '../../phone/help-sheet.js'
import { PhoneLoading } from '../../phone/loading.js'
import { PhoneGroup, PhoneRow } from '../../phone/rows.js'
import { PhoneTrouble } from '../../phone/trouble.js'
import { useSession } from '../../session/session-context.js'
import { PageHeader } from '../../shell/page-header.js'
import { Avatar } from '../../ui/avatar.js'
import { Bone } from '../../ui/bone.js'
import { ButtonLink } from '../../ui/button.js'
import { HoldNote } from '../../ui/hold.js'
import { CalendarCheckIcon } from '../../ui/icons.js'
import { RadioGroup } from '../../ui/radio-group.js'
import { type Status, StatusDot } from '../../ui/status-dot.js'
import { type Board, loadBoard, type PendingCard } from './api.js'
import { useDecidedRequests } from './decided-requests.js'
import { dayMonth, longRange, numericDate, rangeLabel, todayIn } from './format.js'
import { messages } from './messages.js'
import { cardLines } from './pending.js'
import { phoneTimeOffMessages } from './phone-messages.js'
import { TeamCalendarView, teamCalendarDays } from './phone-team-calendar.js'
import { RequestActions } from './request-actions.js'
import { RequestCalendar } from './request-calendar.js'
import { requestParam, teamRequestRoute, teamTimeOffRoute } from './team-routes.js'
import { teamStatus } from './team-status.js'
import { weekStart } from './team-window.js'
import type { BoardView } from './time-off-board.js'

const t = phoneTimeOffMessages.led
const words = messages.timeOff
const viewParam = 'view'

type Balance = Board['balancesDue'][number]

export function requestCheck(card: PendingCard): { tone: Status; label: string } | null {
  const { shortDays, lowestPresent } = card.check
  if (shortDays.length > 0) return { tone: 'warn', label: t.check.short }
  if (card.cltIssues.length > 0) return { tone: 'warn', label: t.check.rules }
  if (lowestPresent === null) return null
  return lowestPresent === 0 ? { tone: 'info', label: t.check.nobody } : { tone: 'ok', label: t.check.fits }
}

export function requestLine(card: PendingCard): string {
  const range = rangeLabel(card.startDate, card.endDate)
  const when = card.kind === 'day_off' ? interpolate(t.dayOff, { when: range }) : range
  const check = requestCheck(card)
  return check ? `${when}, ${check.label}` : when
}

const daysOf = ({ remainingDays, estimated }: Balance) => {
  const days = plural(remainingDays, words.remaining)
  return estimated ? interpolate(words.estimatedLine, { days }) : days
}

export function balanceLine(balance: Balance, today: string): string {
  const { deadline } = balance
  return deadline < today
    ? interpolate(t.overdue, { days: daysOf(balance), date: numericDate(deadline) })
    : interpolate(t.due, { days: daysOf(balance), date: dayMonth(deadline) })
}

function Requests({ cards }: { cards: readonly PendingCard[] }) {
  return (
    <PhoneGroup id="tq-led-requests" title={t.requests} count={cards.length}>
      <ul className="phn-rows with-photos">
        {cards.map((card) => (
          <li key={card.id}>
            <PhoneRow
              to={teamRequestRoute(card.id)}
              whole
              leading={<Avatar name={card.name} personId={card.personId} />}
              title={card.name}
              status={requestCheck(card)?.tone}
              detail={requestLine(card)}
            />
          </li>
        ))}
      </ul>
    </PhoneGroup>
  )
}

function Balances({ balances, today }: { balances: readonly Balance[]; today: string }) {
  if (balances.length === 0) return <p className="tq-nobody tq-none-due">{words.noBalances}</p>
  const help = balances.some(({ estimated }) => estimated)
    ? `${words.balancesHelp} ${words.estimatedHelp}`
    : words.balancesHelp
  return (
    <PhoneGroup
      id="tq-balances"
      title={t.balances}
      count={balances.length}
      aside={<HelpSheet label={words.balancesHelpLabel} text={help} />}
    >
      <ul className="phn-rows with-photos">
        {balances
          .toSorted((left, right) => left.deadline.localeCompare(right.deadline))
          .map((balance) => (
            <li key={`${balance.personId}:${balance.deadline}`}>
              <PhoneRow
                whole
                leading={<Avatar name={balance.name} personId={balance.personId} />}
                title={balance.name}
                detail={balanceLine(balance, today)}
                aside={
                  <span className="tq-status">
                    <StatusDot
                      status={balance.scheduled ? 'ok' : balance.deadline < today ? 'risk' : 'warn'}
                    />
                    {balance.scheduled
                      ? rangeLabel(balance.scheduled.startDate, balance.scheduled.endDate)
                      : words.noDate}
                  </span>
                }
              />
            </li>
          ))}
      </ul>
      <p className="tq-nobody">{words.due.note}</p>
    </PhoneGroup>
  )
}

const views = [
  { value: 'calendar', label: words.views.calendar },
  { value: 'balances', label: words.views.balances },
] as const

export function LedTimeOffView({
  board,
  today,
  ownId,
  view,
  onView,
}: {
  board: Board
  today: string
  ownId: string
  view: BoardView
  onView: (view: BoardView) => void
}) {
  return (
    <>
      <p className="phn-summary">{teamStatus(board)}</p>
      {board.pending.length > 0 ? <Requests cards={board.pending} /> : null}
      <div className="tq-views">
        <RadioGroup
          label={words.views.label}
          hideLabel
          look="plain"
          className="phn-seg is-wide"
          options={views}
          value={view}
          onChange={(next) => {
            haptic('pick')
            onView(next)
          }}
        />
      </div>
      {view === 'balances' ? (
        <Balances balances={board.balancesDue} today={today} />
      ) : (
        <TeamCalendarView board={board} today={today} ownId={ownId} led />
      )}
    </>
  )
}

export function TeamRequestView({
  card,
  board,
  today,
  onDecided,
}: {
  card: PendingCard
  board: Board
  today: string
  onDecided: () => void
}) {
  const { fields } = phoneTimeOffMessages.requests
  const balance = board.balancesDue.find(({ personId }) => personId === card.personId)
  const when = interpolate(words.today.asked, {
    when: longRange(card.startDate, card.endDate),
    days: plural(card.days, words.calendar.days),
  })
  return (
    <div className="phn-page tq-asked">
      <div className="tq-who">
        <Avatar name={card.name} personId={card.personId} size="lg" />
        <h2>{card.name}</h2>
      </div>
      <dl className="tq-facts">
        <div>
          <dt>{card.startDate === card.endDate ? fields.day : fields.period}</dt>
          <dd>{when}</dd>
        </div>
        {balance ? (
          <div>
            <dt>{t.balance}</dt>
            <dd>{balanceLine(balance, today)}</dd>
          </div>
        ) : null}
      </dl>
      <PhoneGroup id="tq-away" title={t.away}>
        <RequestCalendar board={board} card={card} />
        <ul className="tq-lines">
          {cardLines(card).map((line) => (
            <li key={line.text}>
              <StatusDot status={line.tone} />
              <span>{line.text}</span>
            </li>
          ))}
        </ul>
      </PhoneGroup>
      {card.canDecide ? (
        <div className="phn-send">
          <HoldNote />
          <RequestActions card={card} onDecided={onDecided} />
        </div>
      ) : null}
    </div>
  )
}

function TeamRequest({ board, today, id }: { board: Board; today: string; id: string }) {
  const decided = useDecidedRequests()
  const [answered] = useState(() => decided.has(id))
  const toList = useGoBack(teamTimeOffRoute)
  const card = answered ? undefined : board.pending.find((pending) => pending.id === id)
  if (!card)
    return (
      <>
        <PageHeader title={t.request.vacation} />
        <PhoneEmpty
          icon={CalendarCheckIcon}
          title={t.answered.title}
          text={t.answered.text}
          action={
            <ButtonLink to={teamTimeOffRoute} replace>
              {t.answered.action}
            </ButtonLink>
          }
        />
      </>
    )
  return (
    <>
      <PageHeader title={t.request[card.kind]} />
      <TeamRequestView card={card} board={board} today={today} onDecided={toList} />
    </>
  )
}

function LedBones() {
  return (
    <PhoneLoading label={t.loading}>
      <div className="phn-bones" aria-hidden="true">
        <div className="phn-summary">
          <Bone width="204px" height={14} />
        </div>
        <span className="phn-group-title">
          <Bone width="132px" height={14} />
        </span>
        {['46%', '38%'].map((width) => (
          <div className="phn-row" key={width}>
            <Bone className="phn-bone-photo" />
            <span className="phn-row-text">
              <Bone width={width} height={15} />
              <Bone width="58%" height={11} />
            </span>
          </div>
        ))}
        <div className="tq-views">
          <Bone width="100%" height={42} />
        </div>
        <span className="phn-group-title">
          <Bone width="168px" height={14} />
        </span>
        <Bone className="tq-days-bone" />
      </div>
    </PhoneLoading>
  )
}

export function PhoneLedTimeOffPage() {
  const session = useSession()
  const today = todayIn()
  const [params, setParams] = useSearchParams()
  const decided = useDecidedRequests()
  const load = useMemo(
    () => loadBoard({ scope: 'mine', from: weekStart(today), days: teamCalendarDays }),
    [today],
  )
  const resource = useResource(load, { live: true })
  const request = params.get(requestParam)
  useBarTitle(request ? null : t.title)
  const title = <PageHeader title={request ? t.request.vacation : t.title} />
  if (resource.status === 'loading')
    return (
      <>
        {title}
        <LedBones />
      </>
    )
  if (resource.status === 'error')
    return (
      <>
        {title}
        <PhoneTrouble {...t.failed} onRetry={() => resource.retry?.()} />
      </>
    )
  const board = resource.data
  if (request) return <TeamRequest key={request} board={board} today={today} id={request} />
  return (
    <>
      {title}
      <LedTimeOffView
        board={{ ...board, pending: board.pending.filter(({ id }) => !decided.has(id)) }}
        today={today}
        ownId={session.person.id}
        view={params.get(viewParam) === 'balances' ? 'balances' : 'calendar'}
        onView={(view) =>
          setParams(view === 'balances' ? { [viewParam]: view } : {}, {
            replace: true,
            preventScrollReset: true,
          })
        }
      />
    </>
  )
}
