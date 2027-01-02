import { Check } from '@phosphor-icons/react'
import { useState } from 'react'
import { useSearchParams } from 'react-router'
import { useResource } from '../../api/use-resource.js'
import { formatCalendarDate, interpolate } from '../../i18n/format.js'
import { haptic } from '../../phone/app-bridge.js'
import { PhoneEmpty } from '../../phone/empty.js'
import { usePhoneNotice } from '../../phone/frame.js'
import { HelpSheet } from '../../phone/help-sheet.js'
import { PhoneLoading } from '../../phone/loading.js'
import { PhoneMeter } from '../../phone/meter.js'
import { PhoneGroup, PhoneRow } from '../../phone/rows.js'
import { PhoneTrouble } from '../../phone/trouble.js'
import { PageHeader } from '../../shell/page-header.js'
import { Avatar } from '../../ui/avatar.js'
import { Bone } from '../../ui/bone.js'
import { Checkbox } from '../../ui/checkbox.js'
import { PlantIcon } from '../../ui/icons.js'
import { localToday } from '../people/format.js'
import {
  loadMine,
  markAction,
  ownPlanRoute,
  type Plan,
  type PlanActionView,
  type PlanGoalView,
  planParam,
} from './api.js'
import { developmentMessages } from './messages.js'
import { requestError } from './plan-view.js'
import './phone-plan.css'

const text = developmentMessages.mine
const shared = developmentMessages.plan
const t = developmentMessages.phone

const momentOf = (value: string) => formatCalendarDate(value.slice(0, 10))

export const progressOf = ({ actionsDone, actionsTotal }: Plan) =>
  interpolate(shared.progress, { done: actionsDone, total: actionsTotal })

export const closedText = ({ closedAt }: Plan) =>
  closedAt
    ? interpolate(t.closedOn, { date: formatCalendarDate(closedAt.slice(0, 10), 'long') })
    : developmentMessages.status.closed

export function actionKindText({ kind, mentor, trackTitle }: PlanActionView): string {
  const withMentor = mentor ? interpolate(t.mentor, { name: mentor.name }) : ''
  return [`${developmentMessages.kind[kind]}${withMentor}`, trackTitle].filter(Boolean).join(' ')
}

function ActionText({ action, today }: { action: PlanActionView; today: string }) {
  const late = !action.doneAt && action.dueOn < today
  const when = interpolate(late ? t.lateDue : t.due, {
    kind: actionKindText(action),
    date: formatCalendarDate(action.dueOn),
  })
  return (
    <span className="phn-row-text is-whole">
      <span className="phn-row-title">{action.title}</span>
      {action.detail ? <span className="dp-detail">{action.detail}</span> : null}
      <span className={late ? 'phn-row-detail dp-late' : 'phn-row-detail'}>{when}</span>
    </span>
  )
}

function ActionRow({
  action,
  today,
  onMark,
}: {
  action: PlanActionView
  today: string
  onMark?: (done: boolean) => Promise<void>
}) {
  const [wanted, setWanted] = useState<boolean | null>(null)
  const done = wanted ?? action.doneAt !== null
  if (!onMark)
    return (
      <div className="phn-row dp-action">
        <span className={done ? 'dp-box is-on' : 'dp-box'}>
          {done ? <Check weight="bold" role="img" aria-label={shared.done} /> : null}
        </span>
        <ActionText action={action} today={today} />
      </div>
    )
  return (
    <Checkbox
      className="phn-row dp-action"
      checked={done}
      disabled={wanted !== null}
      onChange={(next) => {
        haptic('pick')
        setWanted(next)
        void onMark(next).finally(() => setWanted(null))
      }}
    >
      <ActionText action={action} today={today} />
    </Checkbox>
  )
}

export function Goal({
  goal,
  number,
  today,
  planId,
  onMark,
}: {
  goal: PlanGoalView
  number: number
  today: string
  planId: string
  onMark?: (key: string, done: boolean) => Promise<void>
}) {
  const id = `dp-${planId}-${goal.key}`
  const basis = goal.evidence.map(({ label }) => label.replaceAll(' · ', ', ')).join('; ')
  return (
    <section className="dp-goal" aria-labelledby={id}>
      <h2 id={id}>{`${number}. ${goal.title}`}</h2>
      {goal.why ? <p>{goal.why}</p> : null}
      {basis ? <p className="dp-basis">{interpolate(t.basedOn, { list: basis })}</p> : null}
      <ul className="phn-rows">
        {goal.actions.map((action) => (
          <li key={action.key}>
            <ActionRow
              action={action}
              today={today}
              onMark={onMark ? (done) => onMark(action.key, done) : undefined}
            />
          </li>
        ))}
      </ul>
    </section>
  )
}

export function Trail({ plan, viewerId = null }: { plan: Plan; viewerId?: string | null }) {
  const { approvedBy, approvedAt, lastCheckInAt, nextCheckInOn } = plan
  const own = viewerId === null
  const lines = [
    approvedBy && approvedAt
      ? `${interpolate(approvedBy.id === viewerId ? t.team.approvedByYou : shared.approvedBy, {
          name: approvedBy.name,
          date: momentOf(approvedAt),
        })}.`
      : null,
    lastCheckInAt ? `${interpolate(shared.lastCheckIn, { date: momentOf(lastCheckInAt) })}.` : null,
    nextCheckInOn
      ? interpolate(own ? shared.checkInSelf : `${shared.checkIn}.`, {
          date: formatCalendarDate(nextCheckInOn),
        })
      : null,
  ].filter(Boolean)
  return lines.length > 0 ? <p className="dp-trail">{lines.join(' ')}</p> : null
}

export function PlanScreen({
  plan,
  today,
  onMark,
}: {
  plan: Plan
  today: string
  onMark?: (key: string, done: boolean) => Promise<void>
}) {
  const closed = plan.status === 'closed'
  const progress = progressOf(plan)
  return (
    <>
      <div className="mbr-hero dp-hero">
        {plan.person ? <Avatar name={plan.person.name} personId={plan.person.id} size="lg" /> : null}
        <div>
          <p className="dp-name">
            {text.title}
            <HelpSheet label={t.helpLabel} text={text.help} />
          </p>
          <p className="phn-own-position">{closed ? `${closedText(plan)}, ${progress}` : progress}</p>
        </div>
      </div>
      <div className="dp-meter">
        <PhoneMeter label={text.title} done={plan.actionsDone} total={plan.actionsTotal} />
      </div>
      {(plan.content?.goals ?? []).map((goal, index) => (
        <Goal
          key={goal.key}
          goal={goal}
          number={index + 1}
          planId={plan.id}
          today={today}
          onMark={plan.canMarkActions ? onMark : undefined}
        />
      ))}
      <Trail plan={plan} />
    </>
  )
}

export function PlansView({
  plans,
  chosen,
  today,
  onMark,
}: {
  plans: readonly Plan[]
  chosen: string | null
  today: string
  onMark?: (planId: string, key: string, done: boolean) => Promise<void>
}) {
  const open = plans.filter(({ status }) => status !== 'closed')
  const picked = plans.filter(({ id }) => id === chosen)
  const shown = picked.length > 0 ? picked : open.length > 0 ? open : plans.slice(0, 1)
  const before = picked.length > 0 ? [] : plans.filter((plan) => !shown.includes(plan))
  if (shown.length === 0)
    return <PhoneEmpty icon={PlantIcon} title={text.empty.title} text={text.empty.text} />
  return (
    <>
      {shown.map((plan) => (
        <PlanScreen
          key={plan.id}
          plan={plan}
          today={today}
          onMark={onMark ? (key, done) => onMark(plan.id, key, done) : undefined}
        />
      ))}
      {before.length > 0 ? (
        <PhoneGroup id="dp-before" title={t.before} count={before.length}>
          <ul className="phn-rows">
            {before.map((plan) => (
              <li key={plan.id}>
                <PhoneRow title={closedText(plan)} detail={progressOf(plan)} to={ownPlanRoute(plan.id)} />
              </li>
            ))}
          </ul>
        </PhoneGroup>
      ) : null}
    </>
  )
}

function Plans({ plans, chosen }: { plans: readonly Plan[]; chosen: string | null }) {
  const [shown, setShown] = useState(plans)
  const notify = usePhoneNotice()
  const mark = async (planId: string, key: string, done: boolean, undone = false): Promise<void> => {
    try {
      const next = await markAction(planId, key, done)
      setShown((current) => current.map((plan) => (plan.id === planId ? next : plan)))
      if (undone) return
      notify({
        text: done ? t.marked : t.unmarked,
        tone: 'ok',
        action: { label: t.undo, run: () => void mark(planId, key, !done, true) },
      })
    } catch (error) {
      notify({ text: requestError(error), tone: 'risk' })
    }
  }
  return <PlansView plans={shown} chosen={chosen} today={localToday()} onMark={mark} />
}

export function GoalBones() {
  return ['first', 'second'].map((goal) => (
    <div key={goal} className="dp-goal">
      <Bone width="78%" height={18} />
      <Bone width="92%" height={12} />
      <Bone width="64%" height={12} />
      {['82%', '70%'].map((width) => (
        <div key={width} className="phn-row">
          <Bone className="dp-bone-box" />
          <span className="phn-row-text">
            <Bone width={width} height={15} />
            <Bone width="46%" height={11} />
          </span>
        </div>
      ))}
    </div>
  ))
}

export function PlanBones() {
  return (
    <div className="phn-bones" aria-hidden="true">
      <div className="mbr-hero">
        <Bone className="phn-bone-photo" round />
        <div>
          <Bone width="112px" height={20} />
          <Bone width="148px" height={13} />
        </div>
      </div>
      <GoalBones />
    </div>
  )
}

export function PhonePlanPage() {
  const resource = useResource(loadMine)
  const [params] = useSearchParams()
  return (
    <>
      <PageHeader title={text.title} />
      {resource.status === 'ready' ? (
        <Plans plans={resource.data} chosen={params.get(planParam)} />
      ) : resource.status === 'error' ? (
        <PhoneTrouble {...developmentMessages.failure} onRetry={() => resource.retry?.()} />
      ) : (
        <PhoneLoading label={text.loading}>
          <PlanBones />
        </PhoneLoading>
      )}
    </>
  )
}
