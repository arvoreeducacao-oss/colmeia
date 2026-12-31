import { Plus } from '@phosphor-icons/react'
import { useState } from 'react'
import { Navigate } from 'react-router'
import { interpolate, plural } from '../../i18n/format.js'
import { usePhone } from '../../phone/use-phone.js'
import { leadsSomeone, type Session } from '../../session/session.js'
import { useSession } from '../../session/session-context.js'
import { messages as shellMessages } from '../../shell/messages.js'
import { PageHeader } from '../../shell/page-header.js'
import { Button } from '../../ui/button.js'
import { Chip } from '../../ui/chip.js'
import { HelpTip } from '../../ui/help-tip.js'
import { ListEmpty } from '../../ui/list-empty.js'
import { ModelHead } from '../../ui/model-head.js'
import { ResourceView } from '../../ui/resource-view.js'
import { type Board, cancelTimeOff, loadBoard, loadMine, type MyTimeOff, notPending } from './api.js'
import { useAsking } from './asking.js'
import { balanceHelp, hasEstimatedDays, periodNote } from './balance.js'
import { rangeLabel, todayIn } from './format.js'
import { messages } from './messages.js'
import { canSeeCompanyBoard } from './people-time-off-page.js'
import { PhoneTimeOffPage } from './phone-time-off.js'
import {
  BalancesDue,
  BoardPanel,
  type BoardView,
  PendingRequest,
  unscheduledBalances,
} from './time-off-board.js'
import { TimeOffDialog } from './time-off-form.js'
import { useReloadable } from './use-reloadable.js'

const t = messages.mine

function MyBalance({ mine }: { mine: MyTimeOff }) {
  const today = todayIn()
  return (
    <section className="tm-zone" aria-labelledby="tm-balance">
      <div className="tm-label">
        <h2 id="tm-balance">{t.balance}</h2>
        <HelpTip label={t.balanceHelpLabel} text={balanceHelp(mine.periods)} side="below" />
      </div>
      {mine.periods.length === 0 ? (
        <p className="e-muted">{t.noBalance}</p>
      ) : (
        <ul className="tm-balances">
          {mine.periods.map((period) => (
            <li key={period.acquiredFrom}>
              <b className="tm-big e-num">{plural(period.remainingDays, messages.timeOff.remaining)}</b>
              {period.estimated ? <Chip outlined>{messages.timeOff.estimated}</Chip> : null}
              <span className="e-muted">{periodNote(period, today)}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

export function MyRequests({ mine, onChanged }: { mine: MyTimeOff; onChanged: () => void }) {
  const [problem, setProblem] = useState<string>()
  const cancel = async (id: string) => {
    setProblem(undefined)
    try {
      await cancelTimeOff(id)
      onChanged()
    } catch (error) {
      setProblem(notPending(error) ? messages.timeOff.notPending : messages.timeOff.decisionFailed)
    }
  }
  return (
    <div className="e-card tm-you">
      <MyBalance mine={mine} />
      <section className="tm-zone" aria-labelledby="tm-requests">
        <div className="tm-label">
          <h2 id="tm-requests">{t.yours}</h2>
        </div>
        {mine.requests.length === 0 ? (
          <ListEmpty title={t.none} />
        ) : (
          <ul className="tm-list">
            {mine.requests.map((request) => (
              <li key={request.id} className="tm-row">
                <div className="tm-what">
                  <b>{request.kind === 'vacation' ? messages.form.vacation : messages.form.dayOff}</b>
                  <span className="e-muted">{rangeLabel(request.startDate, request.endDate)}</span>
                </div>
                <Chip outlined={request.status !== 'approved'}>{t.status[request.status]}</Chip>
                {request.status === 'pending' ? (
                  <Button size="sm" variant="quiet" onClick={() => void cancel(request.id)}>
                    {t.cancel}
                  </Button>
                ) : null}
                {request.declineReason ? (
                  <p className="tm-reason">
                    <span className="e-muted">{t.reason}</span>{' '}
                    <span className="e-copyable">{request.declineReason}</span>
                  </p>
                ) : null}
              </li>
            ))}
          </ul>
        )}
        {problem ? (
          <p className="tf-error" role="alert">
            {problem}
          </p>
        ) : null}
      </section>
    </div>
  )
}

export function teamStatus(board: Board): string {
  const waiting = board.pending.filter((card) => card.canDecide).length
  const due = unscheduledBalances(board).length
  if (due > 0) {
    if (waiting === 0 && board.pending.length === 0) return plural(due, t.dueOnly)
    const requests = waiting > 0 ? plural(waiting, t.requests) : plural(board.pending.length, t.teamRequests)
    return interpolate(t.requestsAndDue, { requests, due: plural(due, t.dueShort) })
  }
  if (waiting > 0) return plural(waiting, t.waiting)
  if (board.pending.length > 0) return plural(board.pending.length, t.teamPending)
  return plural(0, t.waiting)
}

export function MyTeam({
  board,
  today,
  leads = true,
  onDecided,
}: {
  board: Board
  today?: string
  leads?: boolean
  onDecided: () => void
}) {
  const [view, setView] = useState<BoardView>('calendar')
  const waiting = board.pending.some((card) => card.canDecide)
  const due = unscheduledBalances(board).length > 0
  const showBalances = () => {
    setView('balances')
    globalThis.document?.getElementById('tm-board')?.scrollIntoView({ behavior: 'smooth' })
  }
  const leadIndex = board.pending.findIndex((card) => card.canDecide)
  return (
    <section className="tm-team" aria-labelledby="tm-team">
      <div className="tm-team-head">
        <h2 className="e-h2" id="tm-team">
          {t.team}
        </h2>
        {leads ? <span className="e-muted">{teamStatus(board)}</span> : null}
      </div>
      {board.pending.length > 0 || due ? (
        <div className="tm-decisions">
          {board.pending.map((card, index) => (
            <PendingRequest key={card.id} card={card} onDecided={onDecided} lead={index === leadIndex} />
          ))}
          <BalancesDue board={board} primary={!waiting} onShow={showBalances} />
        </div>
      ) : null}
      <div id="tm-board">
        <BoardPanel board={board} today={today} view={view} onView={setView} vacationOnly={!leads} />
      </div>
    </section>
  )
}

function DesktopTimeOffPage() {
  const session = useSession()
  const leads = leadsSomeone(session)
  const [asking, setAsking] = useAsking()
  const mine = useReloadable(() => loadMine)
  const board = useReloadable(() => loadBoard({ scope: 'mine' }))
  const today = todayIn()
  const refresh = () => {
    mine.reload()
    board.reload()
  }
  return (
    <>
      <PageHeader
        title={messages.timeOff.title}
        actions={
          <Button variant="primary" onClick={() => setAsking(true)}>
            <Plus aria-hidden="true" />
            {messages.timeOff.ask}
          </Button>
        }
      />
      <div className="e-body tm">
        <ModelHead eyebrow={shellMessages.modes.me} title={messages.timeOff.title} />
        <ResourceView
          resource={mine.resource}
          loading={messages.loading}
          shape="panels"
          error={{ ...messages.failure, title: messages.timeOff.loadError }}
        >
          {(data) => <MyRequests mine={data} onChanged={refresh} />}
        </ResourceView>
        {leads ? null : (
          <ResourceView
            resource={board.resource}
            loading={messages.loading}
            shape="table"
            avatar
            columns={3}
            rows={4}
            error={{ ...messages.failure, title: messages.timeOff.loadError }}
          >
            {(data) => <MyTeam board={data} today={today} leads={false} onDecided={refresh} />}
          </ResourceView>
        )}
      </div>
      <TimeOffDialog
        open={asking}
        today={today}
        noticeDays={mine.resource.status === 'ready' ? mine.resource.data.vacationNoticeDays : 0}
        estimatedBalance={mine.resource.status === 'ready' && hasEstimatedDays(mine.resource.data.periods)}
        onClose={() => setAsking(false)}
        onSent={() => {
          setAsking(false)
          refresh()
        }}
      />
    </>
  )
}

export function MyTimeOffPage() {
  return usePhone() ? <PhoneTimeOffPage /> : <DesktopTimeOffPage />
}

export const timeOffOutsideTeam = (session: Session) =>
  canSeeCompanyBoard(session) ? '/time-off' : '/me/time-off'

export function TeamTimeOffPage() {
  const session = useSession()
  if (!leadsSomeone(session)) return <Navigate to={timeOffOutsideTeam(session)} replace />
  return <LedTimeOff />
}

function LedTimeOff() {
  const board = useReloadable(() => loadBoard({ scope: 'mine' }))
  const today = todayIn()
  return (
    <>
      <PageHeader title={messages.timeOff.teamTitle} />
      <div className="e-body tm">
        <ModelHead eyebrow={shellMessages.nav.groups.my_team} title={messages.timeOff.teamTitle} />
        <ResourceView
          resource={board.resource}
          loading={messages.loading}
          shape="table"
          heading
          avatar
          columns={3}
          rows={4}
          error={{ ...messages.failure, title: messages.timeOff.loadError }}
        >
          {(data) => <MyTeam board={data} today={today} onDecided={board.reload} />}
        </ResourceView>
      </div>
    </>
  )
}
