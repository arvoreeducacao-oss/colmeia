import { useCallback, useState } from 'react'
import { Navigate, useParams, useSearchParams } from 'react-router'
import { useResource } from '../../api/use-resource.js'
import { isMissing, OutsideTeam, useCompanySession, useViewScope } from '../../app/team-scope.js'
import { interpolate, plural } from '../../i18n/format.js'
import { useBarTitle } from '../../phone/bar-title.js'
import { PhoneEmpty } from '../../phone/empty.js'
import { HelpSheet } from '../../phone/help-sheet.js'
import { PhoneLoading } from '../../phone/loading.js'
import { PhoneMeter } from '../../phone/meter.js'
import { PhonePick } from '../../phone/pick.js'
import { PhoneGroup, PhoneRow } from '../../phone/rows.js'
import { PhoneSearch } from '../../phone/search.js'
import { PhoneTrouble } from '../../phone/trouble.js'
import { useSession } from '../../session/session-context.js'
import { PageHeader } from '../../shell/page-header.js'
import { Avatar } from '../../ui/avatar.js'
import { SearchIcon, TeamIcon } from '../../ui/bar-icons.js'
import { Bone } from '../../ui/bone.js'
import { ButtonLink } from '../../ui/button.js'
import { TargetIcon } from '../../ui/icons.js'
import { useUrlFilters } from '../../ui/list-link.js'
import { type Status, StatusDot } from '../../ui/status-dot.js'
import { messages as pastMessages } from '../past-reviews/messages.js'
import { areas, formatRange, useOverview } from '../past-reviews/parts.js'
import { localToday } from '../people/format.js'
import {
  type Cycle,
  type CycleDetail,
  cyclesBase,
  followsAllCycles,
  loadCycle,
  loadCycles,
  loadReviewsToSign,
  type Review,
  type ReviewRow,
} from './performance-api.js'
import { asksOutside, filterReviews, filterStatuses, rowDot, stepState } from './performance-cycle-page.js'
import { cyclesSummary, groupCycles, pendingByCycle } from './performance-cycles-page.js'
import { performanceMessages } from './performance-messages.js'
import { MissingTeamReview, PhoneTeamReview } from './phone-team-review.js'
import { reviewParam, teamCycleRoute, teamReviewRoute } from './review-routes.js'

const list = performanceMessages.cycles
const text = performanceMessages.cycle
const own = performanceMessages.phone
const team = own.team

type Pending = ReadonlyMap<string, { count: number }>

function CycleRow({ cycle, pending }: { cycle: Cycle; pending: number }) {
  return (
    <PhoneRow
      whole
      title={cycle.name}
      detail={
        <>
          {formatRange(cycle.periodStart, cycle.periodEnd)}
          {pending > 0 ? (
            <span className="rv-pending">
              <StatusDot status="warn" />
              {plural(pending, list.toSign)}
            </span>
          ) : null}
        </>
      }
      to={teamCycleRoute(cycle.id)}
    />
  )
}

export function PhoneCycleList({
  cycles,
  toSign,
  history,
}: {
  cycles: readonly Cycle[]
  toSign?: Pending
  history: boolean
}) {
  const past = history ? (
    <div className="rv-history">
      <PhoneRow title={pastMessages.title} detail={own.past} to={areas.team.path} />
    </div>
  ) : null
  if (cycles.length === 0)
    return (
      <>
        <PhoneEmpty icon={TargetIcon} {...list.leaderEmpty} />
        {past}
      </>
    )
  return (
    <>
      <div className="phn-summary rv-summary">
        <p>{cyclesSummary(cycles)}</p>
        <HelpSheet label={team.help} text={list.leaderHelp} />
      </div>
      {groupCycles(cycles).map(({ status, cycles: shown }) => (
        <PhoneGroup key={status} id={`rv-cycles-${status}`} title={list.groups[status]}>
          <ul className="phn-rows">
            {shown.map((cycle) => (
              <li key={cycle.id}>
                <CycleRow
                  cycle={cycle}
                  pending={status === 'open' ? (toSign?.get(cycle.id)?.count ?? 0) : 0}
                />
              </li>
            ))}
          </ul>
        </PhoneGroup>
      ))}
      {past}
    </>
  )
}

function RowBones({ widths, photos = false }: { widths: readonly string[]; photos?: boolean }) {
  return widths.map((width) => (
    <div key={width} className="phn-row">
      {photos ? <Bone className="phn-bone-photo" /> : null}
      <span className="phn-row-text">
        <Bone width={width} height={15} />
        <Bone width="42%" height={11} />
      </span>
    </div>
  ))
}

function ListBones() {
  return (
    <PhoneLoading label={list.loading}>
      <div className="phn-bones" aria-hidden="true">
        <p className="phn-summary">
          <Bone width="62%" height={13} />
        </p>
        {['58%', '48%', '54%'].map((width) => (
          <div key={width}>
            <div className="phn-group-title">
              <Bone width="84px" height={15} />
            </div>
            <RowBones widths={[width]} />
          </div>
        ))}
      </div>
    </PhoneLoading>
  )
}

export function PhoneCyclesPage() {
  const scope = useViewScope()
  const load = useCallback((signal: AbortSignal) => loadCycles(signal, scope), [scope])
  const resource = useResource(load)
  const toSign = useResource(loadReviewsToSign, { live: true })
  const past = useOverview('team')
  useBarTitle(list.leaderTitle)
  return (
    <>
      <PageHeader title={list.leaderTitle} />
      {resource.status === 'loading' ? <ListBones /> : null}
      {resource.status === 'error' ? (
        <PhoneTrouble {...performanceMessages.failure} onRetry={() => resource.retry?.()} />
      ) : null}
      {resource.status === 'ready' ? (
        <PhoneCycleList
          cycles={resource.data}
          toSign={toSign.status === 'ready' ? pendingByCycle(toSign.data) : undefined}
          history={past.status === 'ready' && past.data.reviews.length > 0}
        />
      ) : null}
    </>
  )
}

const nowDot: Record<ReturnType<typeof stepState>[number]['key'], Status> = {
  drafts: 'agent',
  sign: 'warn',
  calibration: 'person',
  conversations: 'person',
}

function Dates({ cycle, today }: { cycle: CycleDetail; today: string }) {
  const steps = stepState(cycle, today).filter(({ key }) => key !== 'drafts' || cycle.counts.drafting > 0)
  return (
    <PhoneGroup id="rv-dates" title={team.dates}>
      <ul className="phn-rows">
        {steps.map(({ key, label, meta, state }) => (
          <li key={key}>
            <PhoneRow
              whole
              title={label}
              detail={meta}
              aside={
                state === 'todo' ? undefined : (
                  <span className="rv-level">
                    <StatusDot status={state === 'done' ? 'ok' : nowDot[key]} />
                    {state === 'done' ? team.done : team.now}
                  </span>
                )
              }
            />
          </li>
        ))}
      </ul>
    </PhoneGroup>
  )
}

function ReviewRows({ cycleId, rows }: { cycleId: string; rows: readonly ReviewRow[] }) {
  return (
    <ul className="phn-rows with-photos">
      {rows.map(({ id, person, status, excludedReason }) => {
        const out = status === 'excluded'
        const name = person?.name ?? '?'
        return (
          <li key={id}>
            <PhoneRow
              leading={<Avatar name={name} personId={person?.id} />}
              title={name}
              status={out ? null : rowDot[status]}
              detail={
                out && excludedReason
                  ? performanceMessages.excludedReason[excludedReason]
                  : performanceMessages.reviewStatus[status]
              }
              to={out ? undefined : teamReviewRoute(cycleId, id)}
            />
          </li>
        )
      })}
    </ul>
  )
}

export const searchFrom = 9

function People({ cycle }: { cycle: CycleDetail }) {
  const [filters, change] = useUrlFilters({ q: '', status: '' })
  const { reviews: rows } = cycle
  const searching = rows.length >= searchFrom
  const present = filterStatuses.filter((status) => rows.some((row) => row.status === status))
  const status = (searching && present.find((candidate) => candidate === filters.status)) || null
  const shown = filterReviews(rows, { query: searching ? filters.q : '', status })
  const inCycle = shown.filter((row) => row.status !== 'excluded')
  const out = status === null ? shown.filter((row) => row.status === 'excluded') : []
  return (
    <>
      {searching ? (
        <div className="rv-filters">
          <PhoneSearch label={text.filters.search} value={filters.q} onChange={(q) => change({ q })} />
          {present.length > 1 ? (
            <PhonePick
              label={text.filters.status}
              options={[
                { value: '', label: text.filters.allStatuses },
                ...present.map((value) => ({ value, label: performanceMessages.reviewStatus[value] })),
              ]}
              value={status ?? ''}
              onChange={(next) => change({ status: next })}
            />
          ) : null}
        </div>
      ) : null}
      {shown.length === 0 ? (
        <p className="mbr-none" role="status">
          {text.filters.none}
        </p>
      ) : null}
      {inCycle.length > 0 ? (
        <PhoneGroup id="rv-in-cycle" title={text.inCycle} count={inCycle.length}>
          <ReviewRows cycleId={cycle.id} rows={inCycle} />
        </PhoneGroup>
      ) : null}
      {out.length > 0 ? (
        <PhoneGroup id="rv-out-of-cycle" title={text.outOfCycle} count={out.length}>
          <ReviewRows cycleId={cycle.id} rows={out} />
        </PhoneGroup>
      ) : null}
    </>
  )
}

export function PhoneCycle({ cycle, today = localToday() }: { cycle: CycleDetail; today?: string }) {
  const { signed, closed, inCycle } = cycle.counts
  const line = interpolate(text.signed, { signed: signed + closed, total: inCycle })
  const empty = cycle.status === 'draft' ? text.draft : cycle.reviews.length === 0 ? text.noReviews : null
  return (
    <>
      {inCycle > 0 && cycle.status !== 'draft' ? (
        <section className="phn-intro">
          <h2>{line}</h2>
          <PhoneMeter label={line} done={signed + closed} total={inCycle} />
        </section>
      ) : null}
      <Dates cycle={cycle} today={today} />
      {empty ? <PhoneEmpty icon={TeamIcon} {...empty} /> : <People cycle={cycle} />}
    </>
  )
}

function CycleBones() {
  return (
    <PhoneLoading label={text.loading}>
      <div className="phn-bones" aria-hidden="true">
        <div className="phn-intro">
          <Bone width="46%" height={18} />
          <Bone width="100%" height={6} />
        </div>
        <div className="phn-group-title">
          <Bone width="56px" height={15} />
        </div>
        <RowBones widths={['44%', '32%', '52%']} />
        <div className="phn-group-title">
          <Bone width="72px" height={15} />
        </div>
        <RowBones photos widths={['48%', '40%', '56%']} />
      </div>
    </PhoneLoading>
  )
}

export function withSigned(cycle: CycleDetail, review: Review): CycleDetail {
  if (!cycle.reviews.some(({ id, status }) => id === review.id && status === 'to_sign')) return cycle
  const { counts } = cycle
  return {
    ...cycle,
    counts: { ...counts, toSign: counts.toSign - 1, signed: counts.signed + 1 },
    reviews: cycle.reviews.map((row) =>
      row.id === review.id ? { ...row, status: 'signed', signedAt: review.signedAt } : row,
    ),
  }
}

function MissingCycle({ companyPath }: { companyPath: string }) {
  const scope = useViewScope()
  return (
    <OutsideTeam follows={(viewer) => scope === 'team' && followsAllCycles(viewer)} to={companyPath}>
      <PhoneEmpty
        icon={SearchIcon}
        {...text.missing}
        action={<ButtonLink to={cyclesBase(scope)}>{text.backToCycles}</ButtonLink>}
      />
    </OutsideTeam>
  )
}

export function PhoneCyclePage() {
  const { cycleId = '' } = useParams()
  const [params] = useSearchParams()
  const session = useSession()
  const company = useCompanySession()
  const scope = useViewScope()
  const load = useCallback(
    (signal: AbortSignal) => loadCycle(cycleId, session, scope)(signal),
    [cycleId, session, scope],
  )
  const resource = useResource(load, { live: true })
  const [signed, setSigned] = useState<readonly Review[]>([])
  const cycle = resource.status === 'ready' ? signed.reduce(withSigned, resource.data) : null
  const asked = params.get(reviewParam)
  const outside = cycle !== null && asksOutside(cycle.reviews, asked)
  const companyPath = `${cyclesBase('all')}/${encodeURIComponent(cycleId)}`
  if (outside && followsAllCycles(company)) return <Navigate to={`${companyPath}?${params}`} replace />
  return (
    <>
      <PageHeader title={cycle?.name ?? text.leaderCrumb} />
      {resource.status !== 'error' ? null : isMissing(resource) ? (
        <MissingCycle companyPath={companyPath} />
      ) : (
        <PhoneTrouble {...performanceMessages.failure} onRetry={() => resource.retry?.()} />
      )}
      {resource.status === 'error' ? null : asked === null ? (
        cycle ? (
          <PhoneCycle cycle={cycle} />
        ) : (
          <CycleBones />
        )
      ) : outside ? (
        <MissingTeamReview cycleId={cycleId} />
      ) : (
        <PhoneTeamReview
          key={asked}
          cycleId={cycleId}
          reviewId={asked}
          waiting={cycle === null}
          onSigned={(review) => setSigned((current) => [...current, review])}
        />
      )}
    </>
  )
}
