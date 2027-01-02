import { type ReactNode, useCallback, useState } from 'react'
import { useSearchParams } from 'react-router'
import { ApiError } from '../../api/fetch-json.js'
import { useResource } from '../../api/use-resource.js'
import { interpolate, plural } from '../../i18n/format.js'
import { haptic } from '../../phone/app-bridge.js'
import { PhoneEmpty } from '../../phone/empty.js'
import { HelpSheet } from '../../phone/help-sheet.js'
import { PhoneLoading } from '../../phone/loading.js'
import { PhoneNumbers } from '../../phone/numbers.js'
import { PhoneGroup, PhoneRow } from '../../phone/rows.js'
import { PhoneTrouble } from '../../phone/trouble.js'
import { useSession } from '../../session/session-context.js'
import { PageHeader } from '../../shell/page-header.js'
import { Avatar } from '../../ui/avatar.js'
import { Bone } from '../../ui/bone.js'
import { LockSimpleIcon } from '../../ui/icons.js'
import { RadioGroup } from '../../ui/radio-group.js'
import { type Status, StatusDot } from '../../ui/status-dot.js'
import { PhoneEvidenceSources, SourcesRow } from '../evidence/phone-sources.js'
import {
  type CalendarItem,
  type Contact,
  type LeaderContent,
  type LeaderSummary,
  type LeaderView,
  loadLeader,
  type PeriodKey,
  periodKeys,
} from './api.js'
import { lastContactText } from './leader-page.js'
import { messages } from './messages.js'
import { usePeriod } from './parts.js'
import { spokenDay } from './phone-conversations.js'
import { talkTime } from './team-summary.js'
import { alertsByWeight, alertText, alertTone, firstName, hourOf, scoreText } from './view.js'
import { Weeks } from './weeks.js'
import './phone-conversations.css'
import './phone-leadership.css'

const t = messages.leader
const p = messages.ledPhone
export const leadershipRoute = '/me/leadership'
export const sourcesParam = 'sources'

type Criterion = { met: boolean }

function Numbers({ view }: { view: LeaderView }) {
  const k = t.kpis
  const { summary, rubric } = view
  const period = messages.periodPhrase[view.period.key]
  const late = summary.contacts.filter((contact) => contact.late).length
  const score = scoreText(summary.score)
  const before = scoreText(summary.previousScore)
  const { given, withExample } = summary.feedbacks
  const talked = interpolate(k.talkedSelf, { period })
  const feedbacks = rubric
    ? { value: String(withExample), beside: interpolate(k.of, { total: given }), label: k.withExample }
    : { value: String(given), label: interpolate(k.given, { period }) }
  return (
    <PhoneGroup
      id="tlk-numbers"
      title={k.label}
      aside={
        <HelpSheet label={p.numbersHelp}>
          <dl className="phn-help-notes">
            {[
              [talked, k.talkedHelp],
              [k.score, k.scoreHelp],
              [feedbacks.label, rubric ? k.withExampleHelp : k.givenHelp],
              [k.late, k.lateHelp],
            ].map(([name = '', text = '']) => (
              <div key={name}>
                <dt>{name.charAt(0).toUpperCase() + name.slice(1)}</dt>
                <dd className="phn-sheet-text">{text}</dd>
              </div>
            ))}
          </dl>
        </HelpSheet>
      }
    >
      <PhoneNumbers
        label={k.label}
        numbers={[
          {
            value: String(summary.talkedWith),
            beside: interpolate(k.of, { total: summary.people }),
            label: talked,
          },
          score
            ? {
                value: score,
                beside: before ? interpolate(k.before, { score: before }) : null,
                label: k.score,
              }
            : { value: p.noScore, label: k.score },
          feedbacks,
          { value: String(late), label: k.late, status: late > 0 ? 'risk' : null },
        ]}
      />
    </PhoneGroup>
  )
}

function Alerts({ summary }: { summary: LeaderSummary }) {
  if (summary.alerts.length === 0) return null
  return (
    <PhoneGroup
      id="tlk-alerts"
      title={t.alertsTitle}
      aside={<HelpSheet label={t.alertsTitle} text={messages.list.columns.alertsHelp} />}
    >
      <ul className="tlk-alerts">
        {alertsByWeight(summary.alerts).map((alert) => (
          <li key={alert.kind === 'weak_criterion' ? `${alert.part}-${alert.key}` : alert.kind}>
            <StatusDot status={alertTone(alert)} />
            {alertText(alert)}
          </li>
        ))}
      </ul>
    </PhoneGroup>
  )
}

export function contactDetail(contact: Contact, now?: Date): string {
  if (contact.lastAt === null) return t.noContact
  if (contact.late && contact.daysWithout !== null)
    return interpolate(p.without, { days: plural(contact.daysWithout, t.daysWithout) })
  const channel = lastContactText(contact).split(' · ')[0] ?? ''
  return `${channel}, ${spokenDay(contact.lastAt, now)}`
}

function Cadence({ summary, now }: { summary: LeaderSummary; now?: Date }) {
  const c = t.cadence
  return (
    <PhoneGroup
      id="tlk-cadence"
      title={c.title}
      aside={
        <>
          <HelpSheet label={c.title} text={c.help} />
          <span className="tlk-weeks">{p.weeks}</span>
        </>
      }
    >
      {summary.contacts.length === 0 ? <p className="mbr-none">{plural(0, t.ownPeople)}</p> : null}
      <ul className="phn-rows with-photos tm-people">
        {summary.contacts.map((contact) => (
          <li key={contact.person.id}>
            <PhoneRow
              leading={<Avatar name={contact.person.name} personId={contact.person.id} />}
              title={contact.person.name}
              status={contact.late ? 'risk' : null}
              detail={contactDetail(contact, now)}
              aside={<Weeks weeks={contact.weeks} />}
            />
          </li>
        ))}
      </ul>
    </PhoneGroup>
  )
}

const calendarTone: Record<CalendarItem['status'], Status> = {
  scheduled: 'info',
  held: 'ok',
  cancelled: 'warn',
}

function CalendarRow({ item, when }: { item: CalendarItem; when: string }) {
  return (
    <li>
      <PhoneRow
        leading={<Avatar name={item.person.name} personId={item.person.id} />}
        title={item.person.name}
        detail={item.onCalendar ? when : `${when}, ${p.offCalendar}`}
        aside={
          <span className="tlk-state">
            <StatusDot status={calendarTone[item.status]} />
            {t.calendar.status[item.status]}
          </span>
        }
      />
    </li>
  )
}

function CalendarGroup({
  id,
  title,
  aside,
  items,
  few,
  empty,
  whenOf,
}: {
  id: string
  title: string
  aside?: ReactNode
  items: readonly CalendarItem[]
  few: number
  empty: string
  whenOf: (item: CalendarItem) => string
}) {
  const [all, setAll] = useState(false)
  const shown = all ? items : items.slice(0, few)
  return (
    <PhoneGroup id={id} title={title} count={items.length || undefined} aside={aside}>
      {items.length === 0 ? <p className="mbr-none">{empty}</p> : null}
      <ul className="phn-rows with-photos">
        {shown.map((item) => (
          <CalendarRow key={`${item.person.id}-${item.startsAt}`} item={item} when={whenOf(item)} />
        ))}
      </ul>
      {items.length > few ? (
        <button
          type="button"
          className="phn-row phn-row-more"
          aria-expanded={all}
          onClick={() => {
            haptic('tap')
            setAll(!all)
          }}
        >
          {all ? t.calendar.showLess : interpolate(t.calendar.showAll, { count: items.length })}
        </button>
      ) : null}
    </PhoneGroup>
  )
}

function Calendar({ items, now = new Date() }: { items: readonly CalendarItem[]; now?: Date }) {
  const c = t.calendar
  const at = now.toISOString()
  const ahead = (item: CalendarItem) => item.status === 'scheduled' || item.startsAt >= at
  return (
    <>
      <CalendarGroup
        id="tlk-next"
        title={c.next}
        aside={<HelpSheet label={c.title} text={`${c.source} ${c.help}`} />}
        items={items.filter(ahead)}
        few={3}
        empty={c.noNext}
        whenOf={({ startsAt }) => {
          const { day, hour } = talkTime(startsAt, now)
          return `${day}, ${hour}`
        }}
      />
      <CalendarGroup
        id="tlk-past"
        title={c.history}
        items={items.filter((item) => !ahead(item)).toReversed()}
        few={2}
        empty={c.noHistory}
        whenOf={({ startsAt }) => `${spokenDay(startsAt, now)}, ${hourOf(startsAt)}`}
      />
    </>
  )
}

function Points({
  id,
  title,
  meta,
  help,
  rows,
}: {
  id: string
  title: string
  meta: string
  help?: boolean
  rows: readonly { key: string; name: string; met: number; total: number }[]
}) {
  if (rows.length === 0) return null
  return (
    <PhoneGroup
      id={id}
      title={title}
      aside={
        <>
          <span className="phn-group-count">{meta}</span>
          {help ? <HelpSheet label={title} text={t.criteriaHelp} /> : null}
        </>
      }
    >
      <ul className="tlk-points">
        {rows.map(({ key, name, met, total }) => (
          <li key={key}>
            <b>{interpolate(t.criterion, { met, total })}</b>
            <span>{name}</span>
          </li>
        ))}
      </ul>
    </PhoneGroup>
  )
}

function Quality({ view }: { view: LeaderView }) {
  const q = t.quality
  const { feedbacks, criteria, meetings } = view.summary
  const counted = criteria.filter(({ total }) => total > 0)
  const given = feedbacks.criteria.filter(({ total }) => total > 0)
  if (view.rubric === null || counted.length + given.length === 0) {
    const [title, text] =
      view.rubric === null ? [q.noRubricTitle, q.noRubricSelf] : [t.noCriteria, t.noCriteriaText]
    return (
      <PhoneGroup id="tlk-quality" title={q.title}>
        <p className="mbr-none tlk-none">
          <b>{title}</b>
          {text}
        </p>
      </PhoneGroup>
    )
  }
  const sets = [
    {
      id: 'tlk-one',
      title: q.oneOnOne,
      meta: plural(meetings.oneOnOnes, q.meetingsMeta),
      rows: counted.filter(({ part }) => part === 'one_on_one'),
    },
    {
      id: 'tlk-results',
      title: q.results,
      meta: plural(meetings.resultsMeetings, q.meetingsMeta),
      rows: counted.filter(({ part }) => part === 'results_meeting'),
    },
    {
      id: 'tlk-feedback',
      title: q.feedback,
      meta: plural(feedbacks.given, q.feedbackMeta),
      rows: given,
    },
  ].filter(({ rows }) => rows.length > 0)
  return sets.map((set, index) => <Points key={set.id} {...set} help={index === 0} />)
}

export function rubricLine(criteria: readonly Criterion[]): string | null {
  if (criteria.length === 0) return null
  const met = criteria.filter((criterion) => criterion.met).length
  return interpolate(plural(criteria.length, p.points), { met })
}

const conversationRoute = (id: string) => `/me/conversations/${encodeURIComponent(id)}`

function Meetings({ content, now }: { content: LeaderContent; now?: Date }) {
  return (
    <PhoneGroup id="tlk-meetings" title={t.meetingsTitle} count={content.meetings.length || undefined}>
      {content.meetings.length === 0 ? <p className="mbr-none">{t.noMeetings}</p> : null}
      <ul className="phn-rows">
        {content.meetings.map(({ id, kind, person, heldAt, score, criteria }) => (
          <li key={id}>
            <PhoneRow
              to={conversationRoute(id)}
              title={
                person
                  ? interpolate(messages.mine.withOne, {
                      kind: messages.kinds[kind],
                      name: firstName(person),
                    })
                  : messages.kinds[kind]
              }
              detail={[spokenDay(heldAt, now), rubricLine(criteria)].filter(Boolean).join(', ')}
              aside={
                <span className={score === null ? 'cv-score is-empty' : 'cv-score'}>
                  {scoreText(score) ?? messages.mine.noScore}
                </span>
              }
            />
          </li>
        ))}
      </ul>
    </PhoneGroup>
  )
}

function Feedbacks({ content, now }: { content: LeaderContent; now?: Date }) {
  const kindOf = new Map(content.meetings.map(({ id, kind }) => [id, kind]))
  return (
    <PhoneGroup id="tlk-given" title={t.feedbacksTitle} count={content.feedbacks.length || undefined}>
      {content.feedbacks.length === 0 ? <p className="mbr-none">{t.noFeedbacks}</p> : null}
      <ul className="phn-rows">
        {content.feedbacks.map(({ id, conversationId, receiver, givenAt, criteria }) => {
          const kind = kindOf.get(conversationId)
          const where = kind && kind !== 'other' ? p.where[kind] : null
          return (
            <li key={id}>
              <PhoneRow
                to={conversationRoute(conversationId)}
                title={[interpolate(p.givenTo, { name: firstName(receiver) }), where]
                  .filter(Boolean)
                  .join(', ')}
                detail={[spokenDay(givenAt, now), rubricLine(criteria)].filter(Boolean).join(', ')}
              />
            </li>
          )
        })}
      </ul>
    </PhoneGroup>
  )
}

export function PhoneLeaderBody({ view, now }: { view: LeaderView; now?: Date }) {
  const { summary, calendar, content } = view
  return (
    <>
      <Numbers view={view} />
      <Alerts summary={summary} />
      <Cadence summary={summary} now={now} />
      {calendar ? <Calendar items={calendar} now={now} /> : null}
      <Quality view={view} />
      {content ? (
        <>
          <Meetings content={content} now={now} />
          <Feedbacks content={content} now={now} />
        </>
      ) : null}
      <p className="cv-note">{t.sealed}</p>
    </>
  )
}

function LeaderBones() {
  return (
    <div className="phn-bones" aria-hidden="true">
      <div className="phn-group-title">
        <Bone width="148px" height={16} />
      </div>
      <ul className="phn-numbers">
        {['52%', '44%', '48%', '40%'].map((width) => (
          <li key={width}>
            <Bone width={width} height={20} />
            <Bone width="82%" height={11} />
          </li>
        ))}
      </ul>
      <div className="phn-group-title">
        <Bone width="164px" height={16} />
      </div>
      {['46%', '52%', '40%', '58%'].map((width) => (
        <div key={width} className="phn-row">
          <Bone className="phn-bone-photo" />
          <span className="phn-row-text">
            <Bone width={width} height={15} />
            <Bone width="60%" height={11} />
          </span>
          <Bone width="104px" height={14} />
        </div>
      ))}
    </div>
  )
}

function Period({ value, onChange }: { value: PeriodKey; onChange: (period: PeriodKey) => void }) {
  return (
    <div className="cv-period">
      <RadioGroup
        label={messages.periods.label}
        hideLabel
        look="plain"
        className="phn-seg is-wide"
        options={periodKeys.map((key) => ({ value: key, label: messages.periods[key] }))}
        value={value}
        onChange={(next) => {
          haptic('pick')
          onChange(next)
        }}
      />
    </div>
  )
}

function Led() {
  const { person } = useSession()
  const [period, setPeriod] = usePeriod()
  const load = useCallback(
    (signal: AbortSignal) => loadLeader(person.id, period, person.id, signal),
    [person.id, period],
  )
  const resource = useResource(load)
  const forbidden =
    resource.status === 'error' && resource.error instanceof ApiError && resource.error.status === 403
  return (
    <>
      <PageHeader title={t.own} />
      {forbidden ? (
        <PhoneEmpty icon={LockSimpleIcon} title={messages.forbidden.title} text={messages.forbidden.text} />
      ) : (
        <>
          <Period value={period} onChange={setPeriod} />
          {resource.status === 'ready' ? (
            <PhoneLeaderBody view={resource.data} />
          ) : resource.status === 'error' ? (
            <PhoneTrouble {...messages.failure} onRetry={() => resource.retry?.()} />
          ) : (
            <PhoneLoading label={p.loading}>
              <LeaderBones />
            </PhoneLoading>
          )}
          {resource.status === 'ready' ? (
            <div className="tlk-sources">
              <SourcesRow to={`${leadershipRoute}?${sourcesParam}`} />
            </div>
          ) : null}
        </>
      )}
    </>
  )
}

export function PhoneLeadershipPage() {
  const [params] = useSearchParams()
  return params.has(sourcesParam) ? <PhoneEvidenceSources /> : <Led />
}
