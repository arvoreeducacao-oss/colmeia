import { Plus } from '@phosphor-icons/react'
import { useCallback } from 'react'
import { Link } from 'react-router'
import { useResource } from '../../api/use-resource.js'
import { interpolate, plural } from '../../i18n/format.js'
import { BarSlot } from '../../phone/bar-slot.js'
import { useBarTitle } from '../../phone/bar-title.js'
import { PhoneEmpty } from '../../phone/empty.js'
import { PhoneLoading } from '../../phone/loading.js'
import { PhoneGroup, PhoneRow } from '../../phone/rows.js'
import { PhoneTrouble } from '../../phone/trouble.js'
import { PageHeader } from '../../shell/page-header.js'
import { Bone } from '../../ui/bone.js'
import { ButtonLink } from '../../ui/button.js'
import { BriefcaseIcon } from '../../ui/icons.js'
import { type Status, StatusDot } from '../../ui/status-dot.js'
import {
  type LeaderActivity,
  type LeaderOpeningRow,
  type LeaderOpenings,
  type LeaderReading,
  openingGroups,
} from './api/schemas.js'
import { daysSince, formatClockOrDay, formatDay, formatWhen } from './format.js'
import { messages } from './messages.js'
import {
  activityLine,
  candidatePath,
  lastHadReading,
  minutes,
  nextLabel,
  ReadingMemory,
  rowFacts,
  sentenceStart,
} from './my-openings-page.js'
import { useRecruiting } from './recruiting-context.js'
import './phone-openings.css'

const text = messages.mine
const t = text.phone
export const openingsRoute = '/me/openings'
export const askRoute = `${openingsRoute}/new`

const inSentence = (value: string) => value.charAt(0).toLocaleLowerCase('pt-BR') + value.slice(1)

function momentOf(row: LeaderOpeningRow, now: Date): string | null {
  if (row.group === 'closed') return null
  if (row.group === 'with_people_team') return interpolate(text.requested, { date: formatDay(row.createdAt) })
  return interpolate(text.openedFor, {
    days: plural(daysSince(row.openedAt ?? row.createdAt, now), text.days),
  })
}

export function openingLine(row: LeaderOpeningRow, now: Date): { text: string; status: Status | null } {
  const facts = rowFacts(row)
  const marked = facts.filter(({ dot }) => dot)
  const line = [...marked, ...facts.filter(({ dot }) => !dot)].map((fact) => fact.text)
  const moment = momentOf(row, now)
  if (moment) line.push(moment)
  return {
    text: line.map((fact, index) => (index === 0 ? fact : inSentence(fact))).join(', '),
    status: marked[0]?.dot ?? null,
  }
}

export function Suggestion({ reading }: { reading: LeaderReading }) {
  return (
    <p className="opn-suggests">
      {reading.suggestion === 'unsure' ? (
        t.unsure
      ) : (
        <>
          {t.suggests} <b>{interpolate(t.suggestion[reading.suggestion], { next: nextLabel(reading) })}</b>
        </>
      )}
      {`. ${text.deciderLine[reading.decider]}.`}
    </p>
  )
}

function NewestReading({ reading, now }: { reading: LeaderReading; now: Date }) {
  return (
    <section className="phn-lead" aria-labelledby="opn-newest">
      <p className="phn-lead-topic">
        <StatusDot status="info" />
        {interpolate(t.topic, { topic: text.latest.eyebrow, title: reading.openingTitle })}
      </p>
      <h2 className="phn-lead-title" id="opn-newest">
        {reading.name}
      </h2>
      <p className="opn-when">
        {[reading.stage, formatWhen(reading.startsAt, now), minutes(reading.durationSeconds)]
          .filter(Boolean)
          .join(', ')}
      </p>
      {reading.summary ? <p className="opn-told">{reading.summary}</p> : null}
      <Suggestion reading={reading} />
      <ButtonLink to={candidatePath(reading.openingId, reading.applicationId)} variant="primary">
        {text.latest.read}
      </ButtonLink>
    </section>
  )
}

export function PhoneActivity({ items, now }: { items: readonly LeaderActivity[]; now: Date }) {
  if (items.length === 0) return null
  return (
    <PhoneGroup id="opn-since" title={text.since}>
      <ul className="phn-rows">
        {items.map((item) => (
          <li key={item.id}>
            <PhoneRow
              whole
              title={activityLine(item).replace(/\.$/, '')}
              detail={<time dateTime={item.at}>{formatClockOrDay(item.at, now)}</time>}
            />
          </li>
        ))}
      </ul>
    </PhoneGroup>
  )
}

export function PhoneOpenings({ data, now }: { data: LeaderOpenings; now: Date }) {
  if (data.openings.length === 0)
    return (
      <PhoneEmpty
        icon={BriefcaseIcon}
        {...text.empty}
        action={
          <ButtonLink to={askRoute} variant="primary">
            {text.ask}
          </ButtonLink>
        }
      />
    )
  const open = plural(data.openings.filter(({ group }) => group === 'open').length, text.open)
  return (
    <>
      <p className="phn-summary">
        {data.newReadings > 0 ? (
          <>
            <b>{plural(data.newReadings, text.readings)}</b>
            {text.readingsTail}
            {open}
          </>
        ) : (
          sentenceStart(open)
        )}
      </p>
      {data.latest ? <NewestReading reading={data.latest} now={now} /> : null}
      {openingGroups.map((group) => {
        const rows = data.openings.filter((row) => row.group === group)
        if (rows.length === 0) return null
        return (
          <PhoneGroup key={group} id={`opn-${group}`} title={text.groups[group]} count={rows.length}>
            <ul className="phn-rows">
              {rows.map((row) => {
                const line = openingLine(row, now)
                return (
                  <li key={row.id}>
                    <PhoneRow
                      whole
                      title={row.title}
                      status={line.status}
                      detail={line.text}
                      to={`${openingsRoute}/${row.id}`}
                    />
                  </li>
                )
              })}
            </ul>
          </PhoneGroup>
        )
      })}
      <PhoneActivity items={data.activity} now={now} />
    </>
  )
}

function ListBones({ reading }: { reading: boolean }) {
  return (
    <PhoneLoading label={text.loading}>
      <div className="phn-bones" aria-hidden="true">
        <p className="phn-summary">
          <Bone width="72%" height={13} />
        </p>
        {reading ? (
          <div className="phn-lead">
            <Bone width="58%" height={11} />
            <Bone width="46%" height={18} />
            <Bone width="64%" height={11} />
            <Bone width="96%" height={13} />
            <Bone width="88%" height={13} />
            <Bone width="70%" height={13} />
            <Bone width="100%" height={46} />
          </div>
        ) : null}
        <div className="phn-group-title">
          <Bone width="76px" height={16} />
        </div>
        {['44%', '62%', '52%'].map((width) => (
          <div key={width} className="phn-row">
            <span className="phn-row-text">
              <Bone width={width} height={15} />
              <Bone width="78%" height={11} />
            </span>
          </div>
        ))}
      </div>
    </PhoneLoading>
  )
}

export function PhoneOpeningsPage() {
  const { client } = useRecruiting()
  const resource = useResource(useCallback(() => client.listMine(), [client]))
  useBarTitle(text.title)
  const some = resource.status === 'ready' && resource.data.openings.length > 0
  return (
    <>
      <PageHeader title={text.title} />
      {some ? (
        <BarSlot>
          <Link className="phn-glass" to={askRoute} aria-label={text.ask}>
            <Plus weight="bold" aria-hidden="true" />
          </Link>
        </BarSlot>
      ) : null}
      {resource.status === 'loading' ? <ListBones reading={lastHadReading()} /> : null}
      {resource.status === 'error' ? (
        <PhoneTrouble {...text.failure} onRetry={() => resource.retry?.()} />
      ) : null}
      {resource.status === 'ready' ? (
        <>
          <ReadingMemory shown={some && resource.data.latest !== null} />
          <PhoneOpenings data={resource.data} now={new Date()} />
        </>
      ) : null}
    </>
  )
}
