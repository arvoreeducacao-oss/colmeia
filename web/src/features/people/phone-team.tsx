import { DotsThree, Swap } from '@phosphor-icons/react'
import { type ReactNode, useCallback, useState } from 'react'
import { Link } from 'react-router'
import type { MyTeam, TeamMember, TeamSection } from '../../../../src/profile/team.js'
import { type Resource, useResource } from '../../api/use-resource.js'
import { interpolate, plural } from '../../i18n/format.js'
import { haptic } from '../../phone/app-bridge.js'
import { BarSlot } from '../../phone/bar-slot.js'
import { usePhoneFrame } from '../../phone/frame.js'
import { HelpSheet } from '../../phone/help-sheet.js'
import { PhoneTrouble } from '../../phone/trouble.js'
import { useSession } from '../../session/session-context.js'
import type { NavItem } from '../../shell/nav.js'
import { PageHeader } from '../../shell/page-header.js'
import { Avatar } from '../../ui/avatar.js'
import { TeamIcon } from '../../ui/bar-icons.js'
import { Bone } from '../../ui/bone.js'
import { ButtonLink } from '../../ui/button.js'
import { Dialog } from '../../ui/dialog.js'
import { EmptyState } from '../../ui/empty-state.js'
import { UserMinusIcon, UserPlusIcon } from '../../ui/icons.js'
import { StatusDot } from '../../ui/status-dot.js'
import type { OpenRequest } from '../admission/api.js'
import { nameInTitle } from '../admission/view.js'
import { type Contact, loadLeader } from '../leadership/api.js'
import { Weeks } from '../leadership/weeks.js'
import { loadOpenPromotions, promotionRoute } from '../promotions/api.js'
import { messages as promotionMessages } from '../promotions/messages.js'
import { teamPromotionRows } from '../promotions/team-promotions.js'
import { capital } from '../time/format.js'
import { localToday } from './format.js'
import { loadMyTeam } from './load.js'
import { messages } from './messages.js'
import { phoneTeamMessages } from './phone-messages.js'
import { memberLine, presentMembers, whoIsOut } from './phone-team-state.js'
import { loadTeamSignals, type TeamSignals } from './team-actions.js'
import { changeRoute, memberRoute, offboardingRoute, teamRoute } from './team-routes.js'

const text = messages.myTeam
const t = phoneTeamMessages

const noSignals: TeamSignals = { actions: {}, board: null }

function MemberRow({
  member,
  signals,
  contact,
  weeks,
  today,
}: {
  member: TeamMember
  signals: TeamSignals | undefined
  contact: Contact | undefined
  weeks: ReactNode
  today: string
}) {
  const line =
    signals && memberLine(member, { ...signals, actions: signals.actions[member.id], contact, today })
  return (
    <li>
      <Link className="phn-row" to={memberRoute(member.id)}>
        <Avatar name={member.name} personId={member.id} />
        <span className="phn-row-text">
          <span className="phn-row-title">{member.name}</span>
          <span className="phn-row-detail">
            {line?.status ? <StatusDot status={line.status} /> : null}
            {line ? <span className="phn-cut">{line.text}</span> : <Bone width="62%" height={11} />}
          </span>
        </span>
        {weeks}
      </Link>
    </li>
  )
}

export function MemberRows({
  section,
  signals,
  contacts,
  today,
}: {
  section: TeamSection
  signals: TeamSignals | undefined
  contacts: readonly Contact[] | undefined
  today: string
}) {
  return (
    <ul className="phn-rows with-photos tm-people">
      {section.people.map((member) => {
        const contact = contacts?.find(({ person }) => person.id === member.id)
        const counts = section.direct && member.group !== 'arriving' && contact
        return (
          <MemberRow
            key={member.id}
            member={member}
            signals={signals}
            contact={contact}
            weeks={counts ? <Weeks weeks={contact.weeks} /> : null}
            today={today}
          />
        )
      })}
    </ul>
  )
}

function People({
  section,
  signals,
  contacts,
  today,
}: {
  section: TeamSection
  signals: TeamSignals | undefined
  contacts: readonly Contact[] | undefined
  today: string
}) {
  const titleId = `tm-${section.leader.id}`
  const talks =
    section.direct && section.people.some(({ id }) => contacts?.some(({ person }) => person.id === id))
  return (
    <section aria-labelledby={titleId}>
      <div className="phn-group-title">
        <h2 id={titleId}>
          {section.direct ? t.people : interpolate(text.under, { name: section.leader.name })}
        </h2>
        {section.direct ? null : <span className="phn-group-count">{section.people.length}</span>}
        {talks ? (
          <span className="tm-weeks-title">
            {t.weeks}
            <HelpSheet label={t.weeksHelp.label} text={t.weeksHelp.text} />
          </span>
        ) : null}
      </div>
      <MemberRows section={section} signals={signals} contacts={contacts} today={today} />
    </section>
  )
}

export function Changes({
  requests,
  team,
  viewerId,
  today,
}: {
  requests: readonly OpenRequest[]
  team: MyTeam
  viewerId: string
  today: string
}) {
  const names = Object.fromEntries(
    team.sections.flatMap(({ people }) => people).map(({ id, name }) => [id, name]),
  )
  const rows = teamPromotionRows(requests, viewerId, names, today)
  if (rows.length === 0) return null
  return (
    <section aria-labelledby="tm-changes">
      <h2 className="phn-group-title" id="tm-changes">
        {promotionMessages.team.title}
      </h2>
      <ul className="phn-rows with-photos">
        {rows.map(({ request, state }) => {
          const name = nameInTitle(request.title)
          return (
            <li key={request.id}>
              <Link className="phn-row" to={promotionRoute(request.id)}>
                <Avatar name={name} personId={request.personId} />
                <span className="phn-row-text">
                  <span className="phn-row-title">{name}</span>
                  <span className="phn-row-detail">
                    <StatusDot status={state.status} />
                    <span className="phn-cut">{capital(state.text)}</span>
                  </span>
                </span>
              </Link>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

function AreaSummary({ useSummary }: { useSummary: () => string | null | undefined }) {
  const summary = useSummary()
  if (summary === null) return null
  return <span className="phn-row-detail">{summary ?? <Bone width="76%" height={11} />}</span>
}

export function Areas({ items }: { items: readonly NavItem[] }) {
  if (items.length === 0) return null
  return (
    <nav aria-labelledby="tm-areas">
      <h2 className="phn-group-title" id="tm-areas">
        {t.areas}
      </h2>
      <ul className="tm-areas">
        {items.map(({ slot, to, label, useSummary }) => (
          <li key={slot}>
            <Link to={to}>
              <span className="phn-row-title">{label}</span>
              {useSummary ? <AreaSummary useSummary={useSummary} /> : null}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  )
}

function TeamMenu({ staffed }: { staffed: boolean }) {
  const [open, setOpen] = useState(false)
  const close = () => setOpen(false)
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
          className="phn-find"
          aria-label={t.menu.open}
          aria-haspopup="dialog"
          onClick={() => {
            haptic('tap')
            setOpen(true)
          }}
        >
          <span>
            <DotsThree weight="bold" aria-hidden="true" />
          </span>
        </button>
      </BarSlot>
      <Dialog open={open} onClose={close} title={t.menu.title}>
        <div className="tm-menu">
          {staffed
            ? row(changeRoute, <Swap weight="bold" aria-hidden="true" />, promotionMessages.propose.title)
            : null}
          {row('/me/openings/new', <UserPlusIcon weight="bold" aria-hidden="true" />, t.menu.opening)}
          {staffed
            ? row(offboardingRoute, <UserMinusIcon weight="bold" aria-hidden="true" />, text.offboard.start)
            : null}
        </div>
      </Dialog>
    </>
  )
}

const boneRows = ['a', 'b', 'c', 'd', 'e']

function TeamBones() {
  return (
    <div role="status" aria-live="polite" aria-busy="true">
      <span className="e-visually-hidden">{text.loading}</span>
      <div className="phn-bones" aria-hidden="true">
        <div className="phn-summary">
          <Bone width="168px" height={14} />
        </div>
        <span className="phn-group-title">
          <Bone width="72px" height={14} />
        </span>
        {boneRows.map((row) => (
          <div key={row} className="phn-row">
            <Bone className="phn-bone-photo" />
            <span className="phn-row-text">
              <Bone width="52%" height={14} />
              <Bone width="68%" height={11} />
            </span>
            <Bone width="105px" height={14} />
          </div>
        ))}
      </div>
    </div>
  )
}

export function TeamView({
  team,
  signals,
  contacts,
  promotions,
  areas,
  viewerId,
  today,
}: {
  team: MyTeam
  signals: TeamSignals | undefined
  contacts: readonly Contact[] | undefined
  promotions: readonly OpenRequest[] | undefined
  areas: readonly NavItem[]
  viewerId: string
  today: string
}) {
  const direct = team.sections.filter((section) => section.direct)
  const indirect = team.sections.filter((section) => !section.direct)
  const known = { signals, contacts, today }
  return (
    <>
      {team.size > 0 ? (
        <p className="phn-summary tm-summary">
          <span>
            <b>{plural(team.size, text.size)}</b>
            {whoIsOut(team, signals?.board ?? null, today)}
          </span>
          <HelpSheet label={text.sizeHelp.label} text={text.sizeHelp.text} />
        </p>
      ) : (
        <EmptyState
          icon={TeamIcon}
          title={text.empty.title}
          text={text.empty.text}
          action={<ButtonLink to="/me/data">{text.empty.action}</ButtonLink>}
        />
      )}
      {direct.map((section) => (
        <People key={section.leader.id} section={section} {...known} />
      ))}
      {promotions ? (
        <>
          <Changes requests={promotions} team={team} viewerId={viewerId} today={today} />
          <Areas items={areas} />
          {indirect.map((section) => (
            <People key={section.leader.id} section={section} {...known} />
          ))}
        </>
      ) : null}
    </>
  )
}

const settled = <T,>(resource: Resource<T>, otherwise: T): T | undefined =>
  resource.status === 'loading' ? undefined : resource.status === 'ready' ? resource.data : otherwise

export function PhoneTeamPage() {
  const session = useSession()
  const viewerId = session.person.id
  const { destinations } = usePhoneFrame()
  const team = useResource(useCallback((signal: AbortSignal) => loadMyTeam(session, signal), [session]))
  const signals = useResource(loadTeamSignals)
  const leader = useResource(
    useCallback((signal: AbortSignal) => loadLeader(viewerId, '15d', viewerId, signal), [viewerId]),
  )
  const promotions = useResource(loadOpenPromotions)
  const areas = destinations.find(({ id }) => id === 'team')?.items.filter(({ to }) => to !== teamRoute) ?? []
  const staffed = team.status !== 'ready' || presentMembers(team.data).length > 0
  return (
    <>
      <PageHeader title={text.title} />
      <TeamMenu staffed={staffed} />
      {team.status === 'loading' ? <TeamBones /> : null}
      {team.status === 'error' ? <PhoneTrouble {...text.error} onRetry={() => team.retry?.()} /> : null}
      {team.status === 'ready' ? (
        <TeamView
          team={team.data}
          signals={settled(signals, noSignals)}
          contacts={leader.status === 'ready' ? leader.data.summary.contacts : undefined}
          promotions={settled(promotions, [])}
          areas={areas}
          viewerId={viewerId}
          today={localToday()}
        />
      ) : null}
    </>
  )
}
