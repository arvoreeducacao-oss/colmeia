import { MagnifyingGlass } from '@phosphor-icons/react'
import { useCallback } from 'react'
import { useParams } from 'react-router'
import { useResource } from '../../api/use-resource.js'
import { isMissing, OutsideTeam } from '../../app/team-scope.js'
import { interpolate, plural } from '../../i18n/format.js'
import { PhoneEmpty } from '../../phone/empty.js'
import { PhoneLoading } from '../../phone/loading.js'
import { PhoneGroup, PhoneRow } from '../../phone/rows.js'
import { PhoneTrouble } from '../../phone/trouble.js'
import { followsHiring } from '../../session/session.js'
import { useMaybeSession } from '../../session/session-context.js'
import { PageHeader } from '../../shell/page-header.js'
import { Avatar } from '../../ui/avatar.js'
import { Bone } from '../../ui/bone.js'
import { ButtonLink } from '../../ui/button.js'
import { StatusDot } from '../../ui/status-dot.js'
import type { LeaderOpening, LeaderReading } from './api/schemas.js'
import { daysSince, formatDay, formatRelativeTime } from './format.js'
import { messages } from './messages.js'
import {
  candidatePath,
  metLine,
  minutes,
  peopleTeamTitle,
  scheduled,
  sentenceStart,
  suggestionDot,
  workplaceOf,
} from './my-openings-page.js'
import { askRoute, openingsRoute, PhoneActivity } from './phone-openings.js'
import { useRecruiting } from './recruiting-context.js'

const text = messages.mine
const t = text.phone
const o = text.opening

function Summary({ opening }: { opening: LeaderOpening }) {
  const waiting = text.status[opening.status] ? `${text.status[opening.status]}.` : null
  const rest = waiting ?? plural(opening.withYou.length, o.summaryWithYou)
  return (
    <p className="phn-summary">
      {opening.newReadings.length > 0 ? (
        <>
          <b>{plural(opening.newReadings.length, o.summaryReadings)}</b>, {rest}
        </>
      ) : (
        sentenceStart(rest)
      )}
    </p>
  )
}

function ReadingRow({
  opening,
  reading,
  now,
}: {
  opening: LeaderOpening
  reading: LeaderReading
  now: Date
}) {
  return (
    <PhoneRow
      whole
      leading={<Avatar name={reading.name} />}
      title={reading.name}
      detail={
        <span className="opn-lines">
          <span>
            {[reading.stage, formatRelativeTime(reading.startsAt, now), minutes(reading.durationSeconds)]
              .filter(Boolean)
              .join(', ')}
          </span>
          <span className="opn-marked">
            <StatusDot status={suggestionDot[reading.suggestion]} />
            {text.suggestionShort[reading.suggestion]}
          </span>
          {metLine(reading) ? <span>{metLine(reading)}</span> : null}
        </span>
      }
      to={candidatePath(opening.id, reading.applicationId)}
    />
  )
}

function PersonRow({
  opening,
  person,
}: {
  opening: LeaderOpening
  person: { applicationId: string; name: string; interviewAt: string | null } & Partial<
    LeaderOpening['withYou'][number]
  >
}) {
  return (
    <PhoneRow
      whole
      leading={<Avatar name={person.name} />}
      title={person.name}
      detail={
        <span className="opn-lines">
          <span>{scheduled(person.interviewAt)}</span>
          {person.previous ? <span>{interpolate(text.metOf, { ...person.previous })}</span> : null}
          {person.enteredAt ? (
            <span>{interpolate(o.movedOn, { date: formatDay(person.enteredAt) })}</span>
          ) : null}
        </span>
      }
      to={candidatePath(opening.id, person.applicationId)}
    />
  )
}

function Stages({ stages }: { stages: LeaderOpening['stages'] }) {
  if (stages.length === 0) return null
  return (
    <PhoneGroup id="opn-stages" title={t.stages}>
      <ul className="phn-rows">
        {stages.map((stage) => (
          <li key={stage.key}>
            <PhoneRow
              title={stage.owner === 'leader' ? o.withYou : stage.name}
              detail={interpolate(t.owner, { who: o.owners[stage.owner] })}
              aside={
                <span className={stage.count === 0 ? 'opn-count is-none' : 'opn-count'}>
                  <span aria-hidden="true">{stage.count}</span>
                  <span className="e-visually-hidden">{plural(stage.count, t.count)}</span>
                </span>
              }
            />
          </li>
        ))}
      </ul>
    </PhoneGroup>
  )
}

function factsOf(opening: LeaderOpening, now: Date, viewerId: string | null): [string, string | null][] {
  const opened = opening.openedAt
    ? `${formatDay(opening.openedAt)}, ${interpolate(text.openedFor, { days: plural(daysSince(opening.openedAt, now), text.days) })}`
    : null
  return [
    [o.requestedBy, opening.requestedBy.id === viewerId ? o.you : opening.requestedBy.name],
    [o.peoplePartner, opening.peoplePartner?.name ?? null],
    [o.seats, String(opening.headcount)],
    [t.team, opening.team],
    [o.where, workplaceOf(opening)],
    [opened ? t.opened : t.asked, opened ?? formatDay(opening.createdAt)],
  ]
}

export function PhoneOpening({
  opening,
  now,
  viewerId,
}: {
  opening: LeaderOpening
  now: Date
  viewerId: string | null
}) {
  const { stage, people } = opening.withPeopleTeam
  return (
    <>
      <Summary opening={opening} />
      {opening.status === 'intake' ? (
        <div className="opn-answer">
          <ButtonLink to={`${askRoute}?opening=${opening.id}`} variant="primary">
            {text.answer}
          </ButtonLink>
        </div>
      ) : null}
      {opening.newReadings.length > 0 ? (
        <PhoneGroup id="opn-new" title={o.newReadings} count={opening.newReadings.length}>
          <ul className="phn-rows with-photos">
            {opening.newReadings.map((reading) => (
              <li key={reading.applicationId}>
                <ReadingRow opening={opening} reading={reading} now={now} />
              </li>
            ))}
          </ul>
        </PhoneGroup>
      ) : null}
      {opening.withYou.length > 0 ? (
        <PhoneGroup id="opn-with-you" title={o.withYou} count={opening.withYou.length}>
          <ul className="phn-rows with-photos">
            {opening.withYou.map((person) => (
              <li key={person.applicationId}>
                <PersonRow opening={opening} person={person} />
              </li>
            ))}
          </ul>
        </PhoneGroup>
      ) : null}
      {people.length > 0 ? (
        <PhoneGroup id="opn-people-team" title={peopleTeamTitle(stage)} count={people.length}>
          <ul className="phn-rows with-photos">
            {people.map((person) => (
              <li key={person.applicationId}>
                <PersonRow opening={opening} person={person} />
              </li>
            ))}
          </ul>
        </PhoneGroup>
      ) : null}
      <Stages stages={opening.stages} />
      <PhoneGroup id="opn-facts" title={o.side}>
        <dl className="phn-facts opn-facts">
          {factsOf(opening, now, viewerId).map(([label, value]) =>
            value ? (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ) : null,
          )}
        </dl>
      </PhoneGroup>
      <PhoneActivity items={opening.activity} now={now} />
    </>
  )
}

function OpeningBones() {
  return (
    <PhoneLoading label={o.loading}>
      <div className="phn-bones" aria-hidden="true">
        <p className="phn-summary">
          <Bone width="82%" height={13} />
        </p>
        <div className="phn-group-title">
          <Bone width="136px" height={16} />
        </div>
        <div className="phn-row">
          <Bone className="phn-bone-photo" />
          <span className="phn-row-text">
            <Bone width="44%" height={15} />
            <Bone width="66%" height={11} />
          </span>
        </div>
        <div className="phn-group-title">
          <Bone width="62px" height={16} />
        </div>
        {['30%', '38%', '26%', '34%', '22%'].map((width) => (
          <div key={width} className="phn-row">
            <span className="phn-row-text">
              <Bone width={width} height={15} />
              <Bone width="32%" height={11} />
            </span>
            <Bone width="20px" height={15} />
          </div>
        ))}
      </div>
    </PhoneLoading>
  )
}

export function PhoneOpeningPage() {
  const { openingId = '' } = useParams()
  const { client } = useRecruiting()
  const session = useMaybeSession()
  const resource = useResource(useCallback(() => client.getMine(openingId), [client, openingId]))
  if (isMissing(resource))
    return (
      <OutsideTeam follows={followsHiring} to={`/openings/${encodeURIComponent(openingId)}`}>
        <PageHeader title={text.crumb} />
        <PhoneEmpty
          icon={MagnifyingGlass}
          {...messages.opening.notFound}
          action={<ButtonLink to={openingsRoute}>{messages.opening.backToOpenings}</ButtonLink>}
        />
      </OutsideTeam>
    )
  return (
    <>
      <PageHeader title={resource.status === 'ready' ? resource.data.title : text.crumb} />
      {resource.status === 'loading' ? <OpeningBones /> : null}
      {resource.status === 'error' ? (
        <PhoneTrouble {...o.failure} onRetry={() => resource.retry?.()} />
      ) : null}
      {resource.status === 'ready' ? (
        <PhoneOpening opening={resource.data} now={new Date()} viewerId={session?.person.id ?? null} />
      ) : null}
    </>
  )
}
