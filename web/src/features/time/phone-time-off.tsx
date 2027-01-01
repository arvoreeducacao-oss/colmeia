import { useEffect, useState } from 'react'
import { announceChange } from '../../api/use-resource.js'
import { haptic } from '../../phone/app-bridge.js'
import { PhoneTrouble } from '../../phone/trouble.js'
import { leadsSomeone } from '../../session/session.js'
import { useSession } from '../../session/session-context.js'
import { pageTitle } from '../../shell/page-header.js'
import { Bone } from '../../ui/bone.js'
import { Dialog } from '../../ui/dialog.js'
import { useOwnLeader } from '../people/own-leader.js'
import { loadBoard, loadMine, type MyTimeOff, type TimeOffKind, type TimeOffRequest } from './api.js'
import { useAsking } from './asking.js'
import { todayIn } from './format.js'
import { messages } from './messages.js'
import { PhoneAskForm } from './phone-ask.js'
import { BalanceCard } from './phone-balance.js'
import { phoneTimeOffMessages } from './phone-messages.js'
import { kindLabel, RequestDetail, RequestRow } from './phone-request.js'
import { TeamSection } from './phone-team.js'
import { calendarDays } from './request-calendar.js'
import { weekStart } from './team-window.js'
import { useReloadable } from './use-reloadable.js'

const t = phoneTimeOffMessages
const firstRequests = 4

export function PhoneTimeOffBones() {
  return (
    <div role="status" aria-live="polite" aria-busy="true">
      <span className="e-visually-hidden">{t.loading}</span>
      <div className="phn-bones" aria-hidden="true">
        <div className="phn-lead tq-balance-bones">
          <Bone width="58%" height={34} />
          <Bone width="100%" height={22} />
          <Bone width="44%" height={14} />
          <Bone width="100%" height={46} />
          <Bone width="64%" height={24} />
        </div>
        <span className="phn-group-title">
          <Bone width="104px" height={14} />
        </span>
        {['46%', '34%'].map((width) => (
          <div className="phn-row" key={width}>
            <span className="phn-row-text">
              <Bone width={width} height={15} />
              <Bone width="40%" height={11} />
            </span>
          </div>
        ))}
        <span className="phn-group-title">
          <Bone width="76px" height={14} />
        </span>
        <Bone className="tq-days-bone" />
      </div>
    </div>
  )
}

export function OwnRequests({
  mine,
  onOpen,
}: {
  mine: MyTimeOff
  onOpen: (request: TimeOffRequest) => void
}) {
  const [all, setAll] = useState(false)
  const { requests } = mine
  const shown = all ? requests : requests.slice(0, firstRequests)
  return (
    <section className="phn-group" aria-labelledby="tq-requests">
      <h2 className="phn-group-title" id="tq-requests">
        {messages.mine.yours}
      </h2>
      {requests.length === 0 ? <p className="tq-nobody">{messages.mine.none}</p> : null}
      <ul className="phn-rows">
        {shown.map((request) => (
          <RequestRow key={request.id} request={request} onOpen={() => onOpen(request)} />
        ))}
        {shown.length < requests.length ? (
          <li>
            <button type="button" className="phn-row tq-request is-more" onClick={() => setAll(true)}>
              {t.requests.all}
            </button>
          </li>
        ) : null}
      </ul>
    </section>
  )
}

export function PhoneTimeOffPage() {
  const session = useSession()
  const today = todayIn()
  const [asking, setAsking] = useAsking()
  const [kind, setKind] = useState<TimeOffKind>('vacation')
  const [opened, setOpened] = useState<TimeOffRequest | null>(null)
  const [reading, setReading] = useState(false)
  const leader = useOwnLeader()
  const mine = useReloadable(() => loadMine)
  const board = useReloadable(() => loadBoard({ scope: 'mine', from: weekStart(today), days: calendarDays }))

  useEffect(() => {
    document.title = pageTitle(messages.timeOff.title)
  }, [])

  const refresh = () => {
    mine.reload()
    board.reload()
    announceChange()
  }
  const ask = (chosen: TimeOffKind) => {
    haptic('tap')
    setKind(chosen)
    setAsking(true)
  }

  if (mine.resource.status === 'loading') return <PhoneTimeOffBones />
  if (mine.resource.status === 'error') {
    return <PhoneTrouble {...t.failed} onRetry={mine.reload} />
  }
  const data = mine.resource.data
  return (
    <div className="tq-page">
      <BalanceCard
        mine={data}
        today={today}
        startDate={session.person.startDate}
        onAsk={() => ask('vacation')}
      />
      <OwnRequests
        mine={data}
        onOpen={(request) => {
          haptic('tap')
          setOpened(request)
          setReading(true)
        }}
      />
      <TeamSection
        board={board.resource}
        today={today}
        leads={leadsSomeone(session)}
        ownId={session.person.id}
        onRetry={board.reload}
      />
      <Dialog
        open={reading}
        onClose={() => setReading(false)}
        title={opened ? kindLabel(opened.kind) : messages.timeOff.title}
      >
        {opened ? (
          <RequestDetail
            request={opened}
            leader={leader}
            onCancelled={() => {
              setReading(false)
              refresh()
            }}
            onAskAgain={() => {
              setReading(false)
              ask(opened.kind)
            }}
          />
        ) : null}
      </Dialog>
      <Dialog
        open={asking}
        onClose={() => setAsking(false)}
        title={messages.form.title}
        description={messages.form.description}
        className="tq-ask"
      >
        <PhoneAskForm
          mine={data}
          today={today}
          initialKind={kind}
          onSent={() => {
            setAsking(false)
            refresh()
          }}
        />
      </Dialog>
    </div>
  )
}
