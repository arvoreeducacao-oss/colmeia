import { useCallback, useEffect, useState } from 'react'
import { Link, Navigate, useParams, useSearchParams } from 'react-router'
import { announceChange, useResource } from '../../api/use-resource.js'
import { isMissing, OutsideTeam } from '../../app/team-scope.js'
import { interpolate, plural } from '../../i18n/format.js'
import { haptic } from '../../phone/app-bridge.js'
import { BarSlot } from '../../phone/bar-slot.js'
import { useBarTitle } from '../../phone/bar-title.js'
import { ByAi } from '../../phone/by-ai.js'
import { ConfirmSheet } from '../../phone/confirm-sheet.js'
import { PhoneEmpty } from '../../phone/empty.js'
import { usePhoneNotice } from '../../phone/frame.js'
import { useGoBack } from '../../phone/go-back.js'
import { PhoneLoading } from '../../phone/loading.js'
import { PhoneGroup } from '../../phone/rows.js'
import { PhoneTrouble } from '../../phone/trouble.js'
import type { Session } from '../../session/session.js'
import { useSession } from '../../session/session-context.js'
import { PageHeader } from '../../shell/page-header.js'
import { AiMark } from '../../ui/ai.js'
import { Avatar } from '../../ui/avatar.js'
import { Button, ButtonLink } from '../../ui/button.js'
import { Dialog } from '../../ui/dialog.js'
import { HoldNote } from '../../ui/hold.js'
import { PencilSimpleIcon, PlantIcon } from '../../ui/icons.js'
import { StatusDot } from '../../ui/status-dot.js'
import { PeopleList } from '../feedback/phone-feedback-start.js'
import { localToday } from '../people/format.js'
import { loadPeople } from '../people/load.js'
import { useReloadable } from '../time/use-reloadable.js'
import {
  approvePlan,
  changedMeanwhile,
  closePlan,
  contentOf,
  editParam,
  loadPlan,
  markAction,
  ownPlanRoute,
  type Plan,
  type PlanCandidate,
  savePlan,
  teamPlanRoute,
  teamPlansPath,
} from './api.js'
import { developmentMessages } from './messages.js'
import { PhonePlanForm } from './phone-edit-plan.js'
import { closedText, Goal, GoalBones, PlanBones, progressOf, Trail } from './phone-plan.js'
import { hasRoomForMentor, type Mentor, mentorsOf, withMentor } from './plan-edit.js'
import { PlanPage } from './plan-page.js'
import { requestError } from './plan-view.js'
import { dotOf } from './plans-page.js'

const shared = developmentMessages.plan
const t = developmentMessages.phone.team
const nobody: ReadonlySet<string> = new Set()

export const callName = ({ person }: { person: Pick<PlanCandidate, 'name' | 'preferredName'> | null }) =>
  person ? (person.preferredName ?? person.name.split(' ')[0] ?? person.name) : ''

function situationOf(plan: Plan): string {
  if (plan.status === 'closed') return `${closedText(plan)}, ${progressOf(plan)}`
  const status = plan.stalled
    ? developmentMessages.stalled[plan.stalled]
    : developmentMessages.status[plan.status]
  return plan.status === 'active' ? `${status}, ${progressOf(plan)}` : status
}

function Hero({ plan }: { plan: Plan }) {
  const { person } = plan
  if (!person) return null
  const role = [person.positionTitle, person.teamName].filter(Boolean).join(' em ')
  return (
    <header className="mbr-hero dp-hero">
      <Avatar name={person.name} personId={person.id} size="lg" />
      <div>
        <h2>{person.name}</h2>
        {role ? <p>{role}</p> : null}
        {plan.status === 'drafting' ? null : (
          <p className="dp-situation">
            {plan.status === 'closed' ? null : <StatusDot status={dotOf(plan)} />}
            {situationOf(plan)}
          </p>
        )}
      </div>
    </header>
  )
}

export function mentorShown(plan: Plan): { person: Mentor; reason: string | null } | null {
  const [chosen] = mentorsOf(plan)
  const suggestion = plan.mentorSuggestion
  if (chosen && chosen.id !== suggestion?.person?.id) return { person: chosen, reason: null }
  if (suggestion?.person && (plan.status === 'to_approve' || (plan.canEdit && !chosen)))
    return { person: suggestion.person, reason: suggestion.reason }
  return chosen ? { person: chosen, reason: null } : null
}

function MentorSheet({
  plan,
  current,
  open,
  onClose,
  onPick,
}: {
  plan: Plan
  current: Mentor
  open: boolean
  onClose: () => void
  onPick: (person: Mentor) => void
}) {
  return (
    <Dialog open={open} onClose={onClose} title={shared.mentorPicker} className="fk-sheet">
      {open ? <MentorChoices plan={plan} current={current} onPick={onPick} /> : null}
    </Dialog>
  )
}

function MentorChoices({
  plan,
  current,
  onPick,
}: {
  plan: Plan
  current: Mentor
  onPick: (person: Mentor) => void
}) {
  const people = useResource(loadPeople)
  if (people.status === 'error') return <PhoneTrouble {...t.peopleError} onRetry={() => people.retry?.()} />
  if (people.status === 'loading')
    return (
      <PhoneLoading label={developmentMessages.list.create.loading}>
        <span />
      </PhoneLoading>
    )
  const excluded = new Set([plan.person?.id, plan.leader?.id, current.id])
  return (
    <PeopleList
      people={people.data.rows
        .filter(({ id, group }) => group === 'active' && !excluded.has(id))
        .map(({ id, name }) => ({ id, name }))}
      nearIds={nobody}
      chosenId={null}
      onPick={({ id, name }) => onPick({ id, name })}
    />
  )
}

function MentorGroup({ plan, onPick }: { plan: Plan; onPick?: (person: Mentor) => void }) {
  const [choosing, setChoosing] = useState(false)
  const shown = mentorShown(plan)
  if (!shown) return null
  const { person, reason } = shown
  return (
    <PhoneGroup id="dp-mentor" title={reason ? shared.mentor : shared.mentorChosen}>
      <div className="phn-row dp-mentor">
        <Avatar name={person.name} personId={person.id} />
        <span className="phn-row-text is-whole">
          <span className="phn-row-title">{person.name}</span>
          {reason ? <span className="phn-row-detail">{reason}</span> : null}
        </span>
        {onPick ? (
          <Button
            variant="tertiary"
            className="phn-link"
            aria-label={t.mentor.changeLabel}
            aria-haspopup="dialog"
            onClick={() => {
              haptic('tap')
              setChoosing(true)
            }}
          >
            {t.mentor.change}
          </Button>
        ) : null}
      </div>
      <MentorSheet
        plan={plan}
        current={person}
        open={choosing}
        onClose={() => setChoosing(false)}
        onPick={(next) => {
          haptic('pick')
          setChoosing(false)
          onPick?.(next)
        }}
      />
    </PhoneGroup>
  )
}

export function closeText(plan: Plan): string {
  const open = plural(plan.actionsTotal - plan.actionsDone, t.close.open)
  return plan.status === 'to_approve' ? interpolate(t.close.unseen, { name: callName(plan) }) : open
}

function ClosePlan({ plan, onClosed }: { plan: Plan; onClosed: () => void }) {
  const [asking, setAsking] = useState(false)
  return (
    <div className="dp-close">
      <Button
        aria-haspopup="dialog"
        onClick={() => {
          haptic('tap')
          setAsking(true)
        }}
      >
        {shared.close}
      </Button>
      <p>{shared.closeHint}</p>
      <ConfirmSheet
        open={asking}
        title={interpolate(t.close.title, { name: callName(plan) })}
        text={closeText(plan)}
        action={shared.close}
        working={t.close.working}
        back={t.close.back}
        describe={requestError}
        onClose={() => setAsking(false)}
        onConfirm={async () => {
          await closePlan(plan.id)
          onClosed()
        }}
      />
    </div>
  )
}

export function TeamPlan({
  plan,
  today = localToday(),
  onChanged,
  onStale,
}: {
  plan: Plan
  today?: string
  onChanged: (plan: Plan) => void
  onStale: () => void
}) {
  const viewerId = useSession().person.id
  const notify = usePhoneNotice()
  const toList = useGoBack(teamPlansPath)
  const [busy, setBusy] = useState(false)
  const name = callName(plan)
  const failed = (error: unknown) => {
    haptic('wrong')
    if (changedMeanwhile(error)) {
      notify({ tone: 'warn', text: t.changed })
      onStale()
    } else notify({ tone: 'risk', text: requestError(error) })
  }
  const leave = (text: string) => {
    haptic('done')
    notify({ tone: 'ok', text })
    announceChange()
    toList()
  }
  const mark = async (key: string, done: boolean, undone = false): Promise<void> => {
    try {
      onChanged(await markAction(plan.id, key, done))
      if (undone) return
      notify({
        tone: 'ok',
        text: done ? developmentMessages.phone.marked : developmentMessages.phone.unmarked,
        action: { label: developmentMessages.phone.undo, run: () => void mark(key, !done, true) },
      })
    } catch (error) {
      failed(error)
    }
  }
  const keepContent = async (content: ReturnType<typeof contentOf>, text: string, undoes: boolean) => {
    const before = contentOf(plan)
    try {
      onChanged(await savePlan(plan.id, content))
      notify({
        tone: 'ok',
        text,
        ...(undoes
          ? {
              action: {
                label: developmentMessages.phone.undo,
                run: () => void savePlan(plan.id, before).then(onChanged, failed),
              },
            }
          : {}),
      })
    } catch (error) {
      failed(error)
    }
  }
  const pickMentor = (person: Mentor) => {
    if (!hasRoomForMentor(plan)) {
      haptic('wrong')
      notify({ tone: 'warn', text: t.mentor.full })
      return
    }
    void keepContent(
      withMentor(contentOf(plan), person, { today, before: mentorsOf(plan) }),
      interpolate(t.mentor.saved, { name: person.name }),
      true,
    )
  }
  const approve = async () => {
    if (busy) return
    setBusy(true)
    try {
      await approvePlan(plan.id)
      leave(interpolate(t.approved, { name }))
    } catch (error) {
      setBusy(false)
      failed(error)
    }
  }
  if (plan.status === 'drafting')
    return (
      <>
        <Hero plan={plan} />
        <p className="dp-drafting" role="status">
          <AiMark state="working" />
          {shared.drafting}
        </p>
        <div className="phn-bones" aria-hidden="true">
          <GoalBones />
        </div>
      </>
    )
  return (
    <div className="phn-page">
      {plan.canEdit ? (
        <BarSlot>
          <Link
            className="phn-glass"
            aria-label={t.edit.title}
            to={`${teamPlanRoute(plan.id)}?${editParam}=1`}
            onClick={() => haptic('tap')}
          >
            <PencilSimpleIcon weight="bold" aria-hidden="true" />
          </Link>
        </BarSlot>
      ) : null}
      <Hero plan={plan} />
      {plan.canApprove ? (
        <div className="dp-draft">
          {plan.aiWritten.length > 0 ? <ByAi>{shared.draftedBy}</ByAi> : null}
          <p>{shared.draftHint}</p>
        </div>
      ) : null}
      {(plan.content?.goals ?? []).map((goal, index) => (
        <Goal
          key={goal.key}
          goal={goal}
          number={index + 1}
          planId={plan.id}
          today={today}
          onMark={plan.canMarkActions ? mark : undefined}
        />
      ))}
      <MentorGroup plan={plan} onPick={plan.canEdit ? pickMentor : undefined} />
      <Trail plan={plan} viewerId={viewerId} />
      {plan.canClose ? (
        <ClosePlan plan={plan} onClosed={() => leave(interpolate(t.close.done, { name }))} />
      ) : null}
      {plan.canApprove ? (
        <div className="phn-send dp-approve">
          <HoldNote />
          <Button variant="primary" sends aria-busy={busy} onClick={() => void approve()}>
            {busy ? t.approving : shared.approve}
          </Button>
        </div>
      ) : null}
    </div>
  )
}

export function MissingPlan() {
  return (
    <PhoneEmpty
      icon={PlantIcon}
      {...shared.missing}
      action={<ButtonLink to={teamPlansPath}>{shared.backToPlans}</ButtonLink>}
    />
  )
}

function LoadedPlan({ planId }: { planId: string }) {
  const [params] = useSearchParams()
  const [drafting, setDrafting] = useState(false)
  const [changed, setChanged] = useState<Plan | null>(null)
  const { resource, reload } = useReloadable(() => loadPlan(planId, 'team'), drafting ? 10_000 : undefined)
  const plan = resource.status === 'ready' ? (changed ?? resource.data) : null
  const status = plan?.status
  useEffect(() => setDrafting(status === 'drafting'), [status])
  const editing = params.has(editParam) && plan?.canEdit === true
  useBarTitle(editing ? t.edit.title : plan?.person ? interpolate(t.of, { name: callName(plan) }) : t.one)
  const refresh = useCallback(() => {
    setChanged(null)
    reload()
  }, [reload])
  if (plan)
    return editing ? (
      <PhonePlanForm plan={plan} onSaved={setChanged} onStale={refresh} />
    ) : (
      <TeamPlan plan={plan} onChanged={setChanged} onStale={refresh} />
    )
  if (isMissing(resource))
    return (
      <OutsideTeam
        follows={({ roles }) => roles.includes('people_team')}
        to={`/development/plans/${encodeURIComponent(planId)}`}
      >
        <MissingPlan />
      </OutsideTeam>
    )
  if (resource.status === 'error')
    return <PhoneTrouble {...developmentMessages.failure} onRetry={() => resource.retry?.()} />
  return (
    <PhoneLoading label={shared.loading}>
      <PlanBones />
    </PhoneLoading>
  )
}

export function PhoneTeamPlanPage() {
  const { planId = '' } = useParams()
  return (
    <>
      <PageHeader title={developmentMessages.list.leaderTitle} />
      <LoadedPlan key={planId} planId={planId} />
    </>
  )
}

export function planHome(plan: Plan, { person, roles }: Pick<Session, 'person' | 'roles'>): string | null {
  if (plan.person?.id === person.id) return ownPlanRoute(plan.id)
  return roles.includes('people_team') ? null : teamPlanRoute(plan.id)
}

export function PhonePlanLink() {
  const { planId = '' } = useParams()
  const session = useSession()
  const load = useCallback((signal: AbortSignal) => loadPlan(planId)(signal), [planId])
  const resource = useResource(load)
  if (resource.status === 'ready') {
    const home = planHome(resource.data, session)
    return home ? <Navigate replace to={home} /> : <PlanPage />
  }
  return (
    <>
      <PageHeader title={shared.back} />
      {isMissing(resource) ? (
        <MissingPlan />
      ) : resource.status === 'error' ? (
        <PhoneTrouble {...developmentMessages.failure} onRetry={() => resource.retry?.()} />
      ) : (
        <PhoneLoading label={shared.loading}>
          <PlanBones />
        </PhoneLoading>
      )}
    </>
  )
}
