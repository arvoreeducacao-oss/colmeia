import { DotsThree, Swap, UserCircleDashed } from '@phosphor-icons/react'
import { type ReactNode, useCallback, useMemo, useState } from 'react'
import { Link, Navigate, useSearchParams } from 'react-router'
import type { HistoryPart } from '../../../../src/profile/history.js'
import { historyRules } from '../../../../src/profile/history.js'
import type { Profile } from '../../../../src/profile/profile.js'
import { ApiError } from '../../api/fetch-json.js'
import { type Resource, useResource } from '../../api/use-resource.js'
import { formatCalendarDate, interpolate, plural } from '../../i18n/format.js'
import { haptic } from '../../phone/app-bridge.js'
import { BarSlot } from '../../phone/bar-slot.js'
import { usePhoneNotice } from '../../phone/frame.js'
import { HelpSheet } from '../../phone/help-sheet.js'
import { PhoneGroup, PhoneRow } from '../../phone/rows.js'
import { PhoneTrouble } from '../../phone/trouble.js'
import type { Session } from '../../session/session.js'
import { useSession } from '../../session/session-context.js'
import { messages as shellMessages } from '../../shell/messages.js'
import { PageHeader } from '../../shell/page-header.js'
import { Avatar } from '../../ui/avatar.js'
import { Bone } from '../../ui/bone.js'
import { Button, ButtonLink } from '../../ui/button.js'
import { Dialog } from '../../ui/dialog.js'
import { EmptyState } from '../../ui/empty-state.js'
import { ArrowSquareOutIcon, ChatCircleTextIcon, UserMinusIcon } from '../../ui/icons.js'
import { StatusDot } from '../../ui/status-dot.js'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../../ui/tabs.js'
import { loadReceivedBy } from '../feedback/api.js'
import { feedbackMessages } from '../feedback/messages.js'
import { StartForm } from '../feedback/start-dialog.js'
import { loadLeader } from '../leadership/api.js'
import { Weeks } from '../leadership/weeks.js'
import { useOverview } from '../past-reviews/parts.js'
import { messages as promotionMessages } from '../promotions/messages.js'
import type { Board, PendingCard } from '../time/api.js'
import { useDecidedRequests } from '../time/decided-requests.js'
import { TodayRequest } from '../time/today-request.js'
import { loadComparison } from './comparison-api.js'
import { comparisonMessages } from './comparison-messages.js'
import { comparisonColumns, hasComparison } from './comparison-section.js'
import { localToday, tenure } from './format.js'
import { isForbidden, loadHistory, loadPersonTimeOff } from './leader-load.js'
import { balanceHelp } from './leader-view.js'
import { loadPerson } from './load.js'
import { messages } from './messages.js'
import { type PastRecord, pastRecordsOf, recordAreas } from './past-records.js'
import { feedbackRecords } from './person-feedbacks.js'
import { proposesFor, readsMore, stateTone, statusChips } from './person-page.js'
import { phoneTeamMessages } from './phone-messages.js'
import {
  growthLines,
  headline,
  type Line,
  loadGrowth,
  talkLine,
  timeOffLines,
  waitingLines,
} from './phone-person-state.js'
import { awayNow, awayText, requestText } from './phone-team-state.js'
import { loadTeamSignals, type TeamSignals } from './team-actions.js'
import { changeOf, memberRoute, offboardingOf } from './team-routes.js'

const text = messages.person
const t = phoneTeamMessages.person

const partTypes = new Set<string>([...historyRules.positions.types, ...historyRules.reviews.types])
const noSignals: TeamSignals = { actions: {}, board: null }
const shownRecords = 10

const views = ['summary', 'journey', 'about'] as const
type View = (typeof views)[number]

const present = ({ person }: Profile) => !person.arriving && person.status !== 'offboarded'

function Partial({ children, onRetry }: { children: ReactNode; onRetry?: () => void }) {
  return (
    <div className="phn-partial" role="status">
      <span>{children}</span>
      {onRetry ? (
        <Button variant="tertiary" onClick={onRetry}>
          {t.retry}
        </Button>
      ) : null}
    </div>
  )
}

function RowBones({ rows }: { rows: number }) {
  return (
    <div className="phn-bones" aria-hidden="true">
      {['a', 'b', 'c'].slice(0, rows).map((row) => (
        <div key={row} className="phn-row">
          <span className="phn-row-text">
            <Bone width="44%" height={14} />
            <Bone width="66%" height={11} />
          </span>
        </div>
      ))}
    </div>
  )
}

export function PartGroup<T>({
  id,
  title,
  aside,
  failed,
  rows = 2,
  resource,
  children,
}: {
  id: string
  title: string
  aside?: (data: T | undefined) => ReactNode
  failed: string
  rows?: number
  resource: Resource<T>
  children: (data: T) => ReactNode
}) {
  if (resource.status === 'error' && isForbidden(resource.error)) return null
  const content = resource.status === 'ready' ? children(resource.data) : null
  if (resource.status === 'ready' && !content) return null
  return (
    <PhoneGroup
      id={id}
      title={title}
      aside={aside?.(resource.status === 'ready' ? resource.data : undefined)}
    >
      {resource.status === 'loading' ? <RowBones rows={rows} /> : null}
      {resource.status === 'error' ? <Partial onRetry={resource.retry}>{failed}</Partial> : null}
      {content}
    </PhoneGroup>
  )
}

const Lines = ({ lines }: { lines: readonly Line[] }) => (
  <ul className="phn-rows">
    {lines.map(({ key, title, detail, status, to }) => (
      <li key={key}>
        <PhoneRow title={title} detail={detail} status={status} to={to} />
      </li>
    ))}
  </ul>
)

export function Hero({ profile, board, today }: { profile: Profile; board: Board | null; today: string }) {
  const { person } = profile
  const away = awayNow(board, person.id, today)
  const tone = stateTone(profile)
  const state = away ? awayText(away) : tone ? statusChips(profile)[0] : null
  return (
    <div className="mbr-hero">
      <Avatar name={person.name} personId={person.id} size="lg" />
      <div>
        <p className="phn-own-name">{person.name}</p>
        <p className="phn-own-position">{headline(person, today)}</p>
        {state ? (
          <p className="mbr-state">
            <StatusDot status={away ? 'info' : (tone ?? 'idle')} />
            {state}
          </p>
        ) : null}
      </div>
    </div>
  )
}

export function Waiting({ lines, board }: { lines: readonly Line[]; board: Board | null }) {
  const [openId, setOpenId] = useState<string | null>(null)
  const card = lines.find(({ key }) => key === openId)?.card
  if (lines.length === 0) return null
  return (
    <PhoneGroup id="mbr-waiting" title={t.waiting.title} count={lines.length}>
      <ul className="phn-rows">
        {lines.map((line) => (
          <li key={line.key}>
            <PhoneRow
              title={line.title}
              detail={line.detail}
              status={line.status}
              to={line.to}
              onOpen={line.card ? () => setOpenId(line.key) : undefined}
            />
          </li>
        ))}
      </ul>
      <Dialog
        open={card !== undefined}
        onClose={() => setOpenId(null)}
        title={card ? requestText([card]) : t.waiting.title}
      >
        {card && board ? <TodayRequest card={card} board={board} /> : null}
      </Dialog>
    </PhoneGroup>
  )
}

function TimeOff({ personId, session }: { personId: string; session: Session }) {
  const copy = messages.leader.timeOff
  const resource = useResource(
    useCallback((signal: AbortSignal) => loadPersonTimeOff(personId, session)(signal), [personId, session]),
    { live: true },
  )
  return (
    <PartGroup
      id="mbr-time-off"
      title={copy.title}
      failed={copy.error.title}
      resource={resource}
      aside={(data) =>
        data && data.periods.length > 0 ? (
          <HelpSheet label={copy.balanceHelpLabel} text={balanceHelp(data.periods)} />
        ) : null
      }
    >
      {(data) => {
        const lines = timeOffLines(data)
        if (lines.length === 0) return <p className="mbr-none">{copy.empty}</p>
        return (
          <ul className="phn-rows">
            {lines.map(({ key, title, detail, state, status }) => (
              <li key={key}>
                <PhoneRow
                  title={title}
                  detail={detail}
                  aside={
                    state && status ? (
                      <span className="mbr-state">
                        <StatusDot status={status} />
                        {state}
                      </span>
                    ) : null
                  }
                />
              </li>
            ))}
          </ul>
        )
      }}
    </PartGroup>
  )
}

function Talks({ personId, viewerId }: { personId: string; viewerId: string }) {
  const resource = useResource(
    useCallback((signal: AbortSignal) => loadLeader(viewerId, '15d', viewerId, signal), [viewerId]),
  )
  return (
    <PartGroup
      id="mbr-talks"
      title={t.talks.title}
      failed={t.talks.error}
      rows={1}
      resource={resource}
      aside={() => (
        <span className="tm-weeks-title">
          {phoneTeamMessages.weeks}
          <HelpSheet label={phoneTeamMessages.weeksHelp.label} text={phoneTeamMessages.weeksHelp.text} />
        </span>
      )}
    >
      {({ summary, calendar }) => {
        const contact = summary.contacts.find(({ person }) => person.id === personId)
        if (!contact) return null
        return (
          <div className="tm-people">
            <PhoneRow
              {...talkLine(contact, calendar, new Date())}
              aside={<Weeks weeks={contact.weeks} />}
              to="/me/leadership"
            />
          </div>
        )
      }}
    </PartGroup>
  )
}

function GrowthPart({
  personId,
  session,
  trialWaits,
}: {
  personId: string
  session: Session
  trialWaits: boolean
}) {
  const resource = useResource(useMemo(() => loadGrowth(personId, session), [personId, session]))
  return (
    <PartGroup id="mbr-growth" title={t.growth.title} failed={t.growth.error} resource={resource}>
      {(growth) => {
        const lines = growthLines(personId, growth, trialWaits)
        return lines.length > 0 ? <Lines lines={lines} /> : null
      }}
    </PartGroup>
  )
}

type DatedEvent = Pick<Profile['events'][number], 'id' | 'summary' | 'occurredAt'> & {
  tier?: Profile['events'][number]['tier']
}

const Dated = ({ events }: { events: readonly DatedEvent[] }) => (
  <ul className="phn-rows">
    {events.map(({ id, summary, occurredAt, tier = 'general' }) => (
      <li key={id}>
        <PhoneRow
          whole
          title={summary}
          detail={[formatCalendarDate(occurredAt.slice(0, 10), 'long'), text.eventTiers[tier]]
            .filter(Boolean)
            .join(', ')}
        />
      </li>
    ))}
  </ul>
)

function HistoryGroup({
  personId,
  part,
  session,
}: {
  personId: string
  part: HistoryPart
  session: Session
}) {
  const resource = useResource(useMemo(() => loadHistory(personId, part, session), [personId, part, session]))
  return (
    <PartGroup
      id={`mbr-${part}`}
      title={messages.leader[part].title}
      failed={messages.leader[part].error.title}
      resource={resource}
    >
      {({ events }) =>
        events.length > 0 ? (
          <Dated events={events} />
        ) : (
          <p className="mbr-none">{messages.leader[part].empty}</p>
        )
      }
    </PartGroup>
  )
}

function ComparisonGroup({ personId, session }: { personId: string; session: Session }) {
  const copy = comparisonMessages
  const resource = useResource(useMemo(() => loadComparison(personId, session), [personId, session]))
  return (
    <PartGroup
      id="mbr-comparison"
      title={copy.title}
      failed={copy.error.title}
      rows={3}
      resource={resource}
      aside={() => <HelpSheet label={copy.helpLabel} text={copy.help} />}
    >
      {(data) =>
        hasComparison(data) ? (
          <div className="mbr-moments e-copyable">
            {comparisonColumns(data, true).map((column) => (
              <section key={column.key} aria-labelledby={`mbr-${column.key}`}>
                <h3 id={`mbr-${column.key}`}>
                  {copy.columns[column.key]}
                  {column.when ? <span>{column.when}</span> : null}
                </h3>
                {column.result.length === 0 ? <p>{copy.none}</p> : null}
                {column.result.map((line) => (
                  <p key={line}>{line}</p>
                ))}
                {(['strengths', 'toWatch'] as const).map((row) =>
                  column[row].length > 0 ? (
                    <div key={row}>
                      <h4>{copy.rows[row]}</h4>
                      <ul>
                        {column[row].map((line) => (
                          <li key={line}>{line}</li>
                        ))}
                      </ul>
                    </div>
                  ) : null,
                )}
                {column.link ? (
                  <Link className="mbr-link" to={column.link.to}>
                    {column.link.label}
                  </Link>
                ) : null}
              </section>
            ))}
          </div>
        ) : (
          <p className="mbr-none">{copy.empty}</p>
        )
      }
    </PartGroup>
  )
}

export function Records({
  id,
  title,
  records,
}: {
  id: string
  title: string
  records: readonly PastRecord[]
}) {
  const [all, setAll] = useState(false)
  if (records.length === 0) return null
  return (
    <PhoneGroup id={id} title={title}>
      <ul className="phn-rows">
        {(all ? records : records.slice(0, shownRecords)).map((record) => (
          <li key={record.key}>
            <PhoneRow
              title={record.title}
              detail={[record.on ? formatCalendarDate(record.on, 'long') : text.past.noDate, record.note]
                .filter(Boolean)
                .join(', ')}
              to={record.to}
            />
          </li>
        ))}
      </ul>
      {!all && records.length > shownRecords ? (
        <Button className="mbr-more" variant="tertiary" onClick={() => setAll(true)}>
          {interpolate(text.past.all, { count: records.length })}
        </Button>
      ) : null}
    </PhoneGroup>
  )
}

function Feedbacks({ personId }: { personId: string }) {
  const resource = useResource(useMemo(() => loadReceivedBy(personId), [personId]))
  return (
    <PartGroup
      id="mbr-feedbacks-part"
      title={text.feedbacks.title}
      failed={text.feedbacks.error}
      resource={resource}
    >
      {({ items, recent }) => {
        if (items.length > 0) return <Lines lines={recordLines(feedbackRecords(items))} />
        if (!recent?.count) return null
        return (
          <p className="mbr-none">
            {interpolate(plural(recent.count, text.feedbacks.recent), { days: recent.days })}
          </p>
        )
      }}
    </PartGroup>
  )
}

const recordLines = (records: readonly PastRecord[]): Line[] =>
  records.map(({ key, title, on, to }) => ({
    key,
    title,
    detail: on ? formatCalendarDate(on, 'long') : text.past.noDate,
    to,
  }))

function Past({ personId, session, mine }: { personId: string; session: Session; mine: boolean }) {
  const resource = useOverview(mine ? 'mine' : 'all')
  if (resource.status === 'error')
    return isForbidden(resource.error) ? null : <Partial onRetry={resource.retry}>{text.past.error}</Partial>
  if (resource.status === 'loading') return null
  return (
    <Records
      id="mbr-past"
      title={text.past.title}
      records={pastRecordsOf(personId, resource.data, recordAreas(personId, session, mine))}
    />
  )
}

export function Journey({
  profile,
  session,
  mine = false,
}: {
  profile: Profile
  session: Session
  mine?: boolean
}) {
  const { person } = profile
  const events = profile.events
    .filter((event) => !partTypes.has(event.type))
    .map((event) => (mine ? event : { ...event, tier: undefined }))
  return (
    <>
      <HistoryGroup personId={person.id} part="positions" session={session} />
      <HistoryGroup personId={person.id} part="reviews" session={session} />
      {mine ? null : <ComparisonGroup personId={person.id} session={session} />}
      <Feedbacks personId={person.id} />
      <Past personId={person.id} session={session} mine={mine} />
      <PhoneGroup id="mbr-history" title={text.history}>
        {events.length > 0 ? <Dated events={events} /> : <p className="mbr-none">{text.historyEmpty}</p>}
      </PhoneGroup>
    </>
  )
}

function People({ people, toOf }: { people: Profile['chain']; toOf: (personId: string) => string }) {
  return (
    <ul className="phn-rows with-photos">
      {people.map(({ id, name, positionTitle }) => (
        <li key={id}>
          <Link className="phn-row" to={toOf(id)}>
            <Avatar name={name} personId={id} />
            <span className="phn-row-text">
              <span className="phn-row-title">{name}</span>
              {positionTitle ? (
                <span className="phn-row-detail">
                  <span className="phn-cut">{positionTitle}</span>
                </span>
              ) : null}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  )
}

export function About({ profile, today }: { profile: Profile; today?: string }) {
  const { person, leader, chain, reports, teamSize } = profile
  const facts: [string, ReactNode][] = [
    [text.facts.position, person.positionTitle],
    [text.facts.level, person.level],
    [text.facts.team, person.teamName],
    [text.facts.leader, leader?.name ?? text.noLeader],
    [
      text.facts.email,
      <a key="email" href={`mailto:${person.workEmail}`}>
        {person.workEmail}
      </a>,
    ],
    [text.facts.startDate, person.startDate && formatCalendarDate(person.startDate, 'long')],
    ...(today && person.startDate && !person.arriving && person.status !== 'offboarded'
      ? [[text.facts.tenure, tenure(person.startDate, today)] as [string, ReactNode]]
      : []),
    ...(person.endDate
      ? [[text.facts.endDate, formatCalendarDate(person.endDate, 'long')] as [string, ReactNode]]
      : []),
  ]
  return (
    <>
      <dl className="mbr-facts">
        {facts.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value || <span className="e-muted">{text.notInformed}</span>}</dd>
          </div>
        ))}
      </dl>
      {chain.length > 0 ? (
        <PhoneGroup id="mbr-chain" title={text.chain}>
          <People people={chain} toOf={(id) => `/people/${id}`} />
        </PhoneGroup>
      ) : null}
      {reports.length > 0 ? (
        <PhoneGroup
          id="mbr-reports"
          title={text.reports}
          aside={<span className="phn-group-count">{plural(teamSize, text.teamSize)}</span>}
        >
          <People people={reports} toOf={memberRoute} />
        </PhoneGroup>
      ) : null}
    </>
  )
}

function MemberMenu({ profile, session }: { profile: Profile; session: Session }) {
  const [open, setOpen] = useState<'menu' | 'feedback' | null>(null)
  const notify = usePhoneNotice()
  const { person } = profile
  const here = present(profile)
  const more = readsMore(profile, session)
  if (!here && !more) return null
  const close = () => setOpen(null)
  const row = (to: string, icon: ReactNode, label: string) => (
    <Link className="phn-menu-row" to={to} onClick={close}>
      {icon}
      <span className="phn-cut">{label}</span>
    </Link>
  )
  return (
    <>
      <BarSlot>
        <button
          type="button"
          className="phn-glass"
          aria-label={interpolate(t.menu.open, { name: person.name })}
          aria-haspopup="dialog"
          onClick={() => {
            haptic('tap')
            setOpen('menu')
          }}
        >
          <DotsThree weight="bold" aria-hidden="true" />
        </button>
      </BarSlot>
      <Dialog open={open === 'menu'} onClose={close} title={person.name}>
        <div className="tm-menu">
          {here ? (
            <button
              type="button"
              className="phn-menu-row"
              onClick={() => {
                haptic('tap')
                setOpen('feedback')
              }}
            >
              <ChatCircleTextIcon weight="bold" aria-hidden="true" />
              <span className="phn-cut">{t.menu.feedback}</span>
            </button>
          ) : null}
          {proposesFor(profile, session)
            ? row(
                changeOf(person.id),
                <Swap weight="bold" aria-hidden="true" />,
                promotionMessages.propose.title,
              )
            : null}
          {here
            ? row(
                offboardingOf(person.id),
                <UserMinusIcon weight="bold" aria-hidden="true" />,
                messages.myTeam.offboard.start,
              )
            : null}
          {more
            ? row(
                `/people/${person.id}`,
                <ArrowSquareOutIcon weight="bold" aria-hidden="true" />,
                shellMessages.seeInPeopleOps,
              )
            : null}
        </div>
      </Dialog>
      <FeedbackSheet
        open={open === 'feedback'}
        person={person}
        onClose={close}
        onSent={() => {
          close()
          haptic('done')
          notify({ text: t.feedbackSent, tone: 'ok' })
        }}
      />
    </>
  )
}

function FeedbackSheet({
  open,
  person,
  onClose,
  onSent,
}: {
  open: boolean
  person: { id: string; name: string }
  onClose: () => void
  onSent: () => void
}) {
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={t.menu.feedback}
      description={feedbackMessages.start.offer.text}
    >
      <StartForm mode="offer" people={[]} person={person} onClose={onClose} onSaved={onSent} />
    </Dialog>
  )
}

export function MemberBones() {
  return (
    <div role="status" aria-live="polite" aria-busy="true">
      <span className="e-visually-hidden">{text.loading}</span>
      <div className="phn-bones" aria-hidden="true">
        <div className="mbr-hero">
          <Bone className="mbr-bone-photo" />
          <div>
            <Bone width="148px" height={18} />
            <Bone width="196px" height={12} />
          </div>
        </div>
        <Bone className="mbr-bone-tabs" />
      </div>
      <RowBones rows={3} />
      <RowBones rows={3} />
    </div>
  )
}

export function MemberView({
  profile,
  signals,
  session,
  today,
  view,
  onView,
}: {
  profile: Profile
  signals: TeamSignals
  session: Session
  today: string
  view: View
  onView: (view: View) => void
}) {
  const decided = useDecidedRequests()
  const { person, leader } = profile
  const direct = leader?.id === session.person.id
  const actions = signals.actions[person.id]
  const cards = (signals.board?.pending ?? []).filter(
    ({ id, personId, canDecide }: PendingCard) => canDecide && personId === person.id && !decided.has(id),
  )
  const waiting = waitingLines(person.id, cards, actions, direct)
  return (
    <>
      <PageHeader title={person.name} />
      <MemberMenu profile={profile} session={session} />
      <Hero profile={profile} board={signals.board} today={today} />
      <Tabs className="mbr-tabs" value={view} onValueChange={(next) => onView(next as View)}>
        <TabsList aria-label={t.tabs.label}>
          {views.map((item) => (
            <TabsTrigger key={item} value={item}>
              {t.tabs[item]}
            </TabsTrigger>
          ))}
        </TabsList>
        <TabsContent value="summary">
          <Waiting lines={waiting} board={signals.board} />
          <TimeOff personId={person.id} session={session} />
          {direct && present(profile) ? <Talks personId={person.id} viewerId={session.person.id} /> : null}
          <GrowthPart
            personId={person.id}
            session={session}
            trialWaits={waiting.some(({ key }) => key === 'trial')}
          />
        </TabsContent>
        <TabsContent value="journey">
          <Journey profile={profile} session={session} />
        </TabsContent>
        <TabsContent value="about">
          <About profile={profile} />
        </TabsContent>
      </Tabs>
    </>
  )
}

export function PhoneMemberPage({ personId }: { personId: string }) {
  const session = useSession()
  const [params, setParams] = useSearchParams()
  const view = views.find((item) => item === params.get('tab')) ?? 'summary'
  const profile = useResource(
    useCallback((signal: AbortSignal) => loadPerson(personId, session, signal), [personId, session]),
    { live: true },
  )
  const signals = useResource(loadTeamSignals, { live: true })
  if (profile.status === 'error') {
    const missing = profile.error instanceof ApiError && profile.error.status === 404
    return (
      <>
        <PageHeader title={missing ? text.notFound.title : messages.myTeam.title} />
        {missing ? (
          <EmptyState
            icon={UserCircleDashed}
            title={text.notFound.title}
            text={text.notFound.text}
            action={<ButtonLink to="/me/team">{phoneTeamMessages.backToTeam}</ButtonLink>}
          />
        ) : (
          <PhoneTrouble {...text.error} onRetry={() => profile.retry?.()} />
        )}
      </>
    )
  }
  if (profile.status === 'loading' || signals.status === 'loading') return <MemberBones />
  if (profile.data.relation !== 'leader') return <Navigate replace to={`/people/${personId}`} />
  return (
    <MemberView
      profile={profile.data}
      signals={signals.status === 'ready' ? signals.data : noSignals}
      session={session}
      today={localToday()}
      view={view}
      onView={(next) => {
        haptic('pick')
        setParams(next === 'summary' ? {} : { tab: next }, { replace: true })
      }}
    />
  )
}
