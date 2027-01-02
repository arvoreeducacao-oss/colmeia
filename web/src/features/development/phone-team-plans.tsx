import { Plus } from '@phosphor-icons/react'
import { type ReactNode, useEffect, useState } from 'react'
import { interpolate } from '../../i18n/format.js'
import { haptic } from '../../phone/app-bridge.js'
import { BarSlot } from '../../phone/bar-slot.js'
import { useBarTitle } from '../../phone/bar-title.js'
import { PhoneEmpty } from '../../phone/empty.js'
import { usePhoneNotice } from '../../phone/frame.js'
import { HelpSheet } from '../../phone/help-sheet.js'
import { PhoneLoading } from '../../phone/loading.js'
import { phoneMessages } from '../../phone/messages.js'
import { PhoneGroup, PhoneRow } from '../../phone/rows.js'
import { PhoneSearch } from '../../phone/search.js'
import { PhoneTrouble } from '../../phone/trouble.js'
import { PageHeader } from '../../shell/page-header.js'
import { AiMark } from '../../ui/ai.js'
import { Avatar } from '../../ui/avatar.js'
import { Bone } from '../../ui/bone.js'
import { Button } from '../../ui/button.js'
import { PlantIcon } from '../../ui/icons.js'
import { useUrlFilters } from '../../ui/list-link.js'
import { matches } from '../../ui/listbox.js'
import { RadioGroup } from '../../ui/radio-group.js'
import { cyclesBase } from '../reviews/performance-api.js'
import { useReloadable } from '../time/use-reloadable.js'
import { loadCandidates, loadPlans, type PlanCandidate, type PlanSummary, teamPlanRoute } from './api.js'
import { developmentMessages } from './messages.js'
import { NewPlanSheet } from './phone-new-plan.js'
import { callName } from './phone-team-plan.js'
import {
  cycleLine,
  dotOf,
  inState,
  type PlanState,
  plansSummary,
  sortPlans,
  useOpenCycle,
} from './plans-page.js'

const text = developmentMessages.list
const t = developmentMessages.phone.team
const states = ['all', 'to_approve', 'stalled', 'active'] as const satisfies readonly PlanState[]
export const searchFrom = 9
export const firstPeople = 6

const nameOf = ({ person }: PlanSummary) => person?.name ?? '?'

function situationOf(plan: PlanSummary): string {
  if (plan.stalled) return developmentMessages.stalled[plan.stalled]
  return plan.status === 'drafting' ? text.drafting : developmentMessages.status[plan.status]
}

function PlanRow({ plan }: { plan: PlanSummary }) {
  const writing = plan.status === 'drafting' && !plan.stalled
  return (
    <PhoneRow
      leading={<Avatar name={nameOf(plan)} personId={plan.person?.id} />}
      title={nameOf(plan)}
      status={writing || plan.status === 'closed' ? null : dotOf(plan)}
      detail={
        writing ? (
          <span className="dp-writing">
            <AiMark state="working" />
            {situationOf(plan)}
          </span>
        ) : (
          situationOf(plan)
        )
      }
      aside={
        plan.actionsTotal > 0 ? (
          <span className="dp-amount">
            {interpolate(text.progress, { done: plan.actionsDone, total: plan.actionsTotal })}
            <span className="e-visually-hidden"> {t.actionsDone}</span>
          </span>
        ) : null
      }
      to={teamPlanRoute(plan.id)}
    />
  )
}

function WithoutPlan({
  people,
  onPick,
}: {
  people: readonly PlanCandidate[]
  onPick: (personId: string) => void
}) {
  const [whole, setWhole] = useState(false)
  const shown = whole ? people : people.slice(0, firstPeople)
  return (
    <PhoneGroup id="dp-without" title={t.without} count={people.length}>
      <ul className="phn-rows with-photos">
        {shown.map(({ id, name }) => (
          <li key={id}>
            <PhoneRow leading={<Avatar name={name} personId={id} />} title={name} onOpen={() => onPick(id)} />
          </li>
        ))}
      </ul>
      {shown.length < people.length ? (
        <div className="dp-more">
          <Button variant="tertiary" className="phn-link" onClick={() => setWhole(true)}>
            {interpolate(t.showAll, { count: people.length })}
          </Button>
        </div>
      ) : null}
    </PhoneGroup>
  )
}

export function PhoneTeamPlans({
  plans,
  candidates,
  onReloadCandidates,
  next,
  onAsk,
}: {
  plans: readonly PlanSummary[]
  candidates: readonly PlanCandidate[] | 'failed'
  onReloadCandidates?: () => void
  next?: ReactNode
  onAsk: (personId: string | null) => void
}) {
  const [filters, change] = useUrlFilters({ q: '', state: 'all' })
  const people = candidates === 'failed' ? [] : candidates
  const searching = plans.length + people.length >= searchFrom
  const query = searching ? filters.q : ''
  const counts = states.map((id) => ({ id, count: plans.filter((plan) => inState(plan, id)).length }))
  const present = counts.filter(({ id, count }) => id === 'all' || count > 0)
  const state = present.find(({ id }) => id === filters.state)?.id ?? 'all'
  const shown = sortPlans(plans).filter((plan) => inState(plan, state) && matches(nameOf(plan), query))
  const without = state === 'all' ? people.filter(({ name }) => matches(name, query)) : []
  if (plans.length === 0)
    return (
      <>
        <PhoneEmpty
          icon={PlantIcon}
          {...text.empty}
          action={
            <Button variant="primary" onClick={() => onAsk(null)}>
              {text.create.open}
            </Button>
          }
        />
        {next}
      </>
    )
  return (
    <>
      <div className="phn-summary dp-summary">
        <p>{plansSummary(plans)}</p>
        <HelpSheet label={t.help} text={`${text.leaderHelp} ${t.stalledHelp}`} />
      </div>
      {searching ? (
        <div className="dp-find">
          <PhoneSearch label={text.filters.search} value={filters.q} onChange={(q) => change({ q })} />
        </div>
      ) : null}
      {present.length > 2 ? (
        <RadioGroup
          className="phn-chips"
          look="plain"
          label={text.filters.state}
          hideLabel
          value={state}
          onChange={(next) => {
            haptic('pick')
            change({ state: next })
          }}
          options={present.map(({ id, count }) => ({
            value: id,
            label: interpolate(t.filter, { label: text.filters.states[id], count }),
          }))}
        />
      ) : null}
      <ul className="phn-rows with-photos">
        {shown.map((plan) => (
          <li key={plan.id}>
            <PlanRow plan={plan} />
          </li>
        ))}
      </ul>
      {without.length > 0 ? <WithoutPlan key={query} people={without} onPick={onAsk} /> : null}
      {candidates === 'failed' && state === 'all' ? (
        <div className="phn-partial" role="status">
          <span>{t.withoutFailed}</span>
          <Button variant="tertiary" onClick={onReloadCandidates}>
            {phoneMessages.retry}
          </Button>
        </div>
      ) : null}
      {shown.length + without.length === 0 ? (
        <p className="mbr-none" role="status">
          {query ? interpolate(t.noMatch, { query: query.trim() }) : text.filters.none}
        </p>
      ) : null}
      {next}
    </>
  )
}

function OpenCycleRow() {
  const cycle = useOpenCycle()
  if (!cycle) return null
  return (
    <PhoneGroup id="dp-cycle" title={text.cycle.label}>
      <PhoneRow
        whole
        title={cycle.name}
        status={cycle.counts.signed < cycle.counts.inCycle ? 'warn' : 'ok'}
        detail={cycleLine(cycle).join(', ')}
        to={`${cyclesBase('team')}/${cycle.id}`}
      />
    </PhoneGroup>
  )
}

function ListBones() {
  return (
    <PhoneLoading label={text.loading}>
      <div className="phn-bones" aria-hidden="true">
        <p className="phn-summary">
          <Bone width="46%" height={13} />
        </p>
        <div className="phn-chips">
          {['78px', '122px', '104px'].map((width) => (
            <Bone key={width} width={width} height={44} />
          ))}
        </div>
        {['44%', '36%', '52%', '40%'].map((width) => (
          <div key={width} className="phn-row">
            <Bone className="phn-bone-photo" />
            <span className="phn-row-text">
              <Bone width={width} height={15} />
              <Bone width="34%" height={11} />
            </span>
          </div>
        ))}
      </div>
    </PhoneLoading>
  )
}

const loadTeam = (signal: AbortSignal) => loadPlans(signal, 'team')
const loadPeopleWithout = (signal: AbortSignal) => loadCandidates(signal, 'team')

export function PhoneTeamPlansPage() {
  const notify = usePhoneNotice()
  const [writing, setWriting] = useState(false)
  const plans = useReloadable(() => loadTeam, writing ? 10_000 : undefined)
  const candidates = useReloadable(() => loadPeopleWithout)
  const [asking, setAsking] = useState<{ personId: string | null } | null>(null)
  const { resource } = plans
  const ready = resource.status === 'ready' ? resource.data : null
  useEffect(() => {
    if (ready) setWriting(ready.some(({ status }) => status === 'drafting'))
  }, [ready])
  useBarTitle(text.leaderTitle)
  const ask = (personId: string | null) => {
    haptic('tap')
    setAsking({ personId })
  }
  return (
    <>
      <PageHeader title={text.leaderTitle} />
      {ready ? (
        <BarSlot>
          <button
            type="button"
            className="phn-glass"
            aria-label={text.create.open}
            aria-haspopup="dialog"
            onClick={() => ask(null)}
          >
            <Plus weight="bold" aria-hidden="true" />
          </button>
        </BarSlot>
      ) : null}
      {resource.status === 'loading' ? <ListBones /> : null}
      {resource.status === 'error' ? (
        <PhoneTrouble {...developmentMessages.failure} onRetry={() => resource.retry?.()} />
      ) : null}
      {ready ? (
        <PhoneTeamPlans
          plans={ready}
          candidates={
            candidates.resource.status === 'ready'
              ? candidates.resource.data
              : candidates.resource.status === 'error'
                ? 'failed'
                : []
          }
          onReloadCandidates={candidates.reload}
          next={<OpenCycleRow />}
          onAsk={ask}
        />
      ) : null}
      <NewPlanSheet
        asking={asking}
        candidates={candidates.resource}
        onClose={() => setAsking(null)}
        onCreated={(person) => {
          haptic('done')
          setAsking(null)
          setWriting(true)
          plans.reload()
          candidates.reload()
          notify({ tone: 'ok', text: interpolate(t.asked, { name: callName({ person }) }) })
        }}
      />
    </>
  )
}
