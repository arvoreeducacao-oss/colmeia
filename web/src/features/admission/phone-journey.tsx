import {
  ArrowSquareOut,
  CaretRight,
  ChatsCircle,
  CheckCircle,
  Handshake,
  IconContext,
  LockSimple,
} from '@phosphor-icons/react'
import { type ReactNode, useCallback, useState } from 'react'
import { Link, Navigate, useParams } from 'react-router'
import type { Profile } from '../../../../src/profile/profile.js'
import { announceChange, useResource } from '../../api/use-resource.js'
import { formatCalendarDate, interpolate, plural } from '../../i18n/format.js'
import { haptic } from '../../phone/app-bridge.js'
import { PhoneEmpty } from '../../phone/empty.js'
import { usePhoneNotice } from '../../phone/frame.js'
import { useGoBack } from '../../phone/go-back.js'
import { GrowingField } from '../../phone/growing-field.js'
import { PhoneMeter } from '../../phone/meter.js'
import { PhoneGroup, PhoneRow } from '../../phone/rows.js'
import { PhoneTrouble } from '../../phone/trouble.js'
import { useSession } from '../../session/session-context.js'
import { PageHeader } from '../../shell/page-header.js'
import { Bone } from '../../ui/bone.js'
import { Button, ButtonLink } from '../../ui/button.js'
import { Dialog } from '../../ui/dialog.js'
import { RadioGroup } from '../../ui/radio-group.js'
import { StatusDot } from '../../ui/status-dot.js'
import { loadMine } from '../learning/api.js'
import { KindIcon } from '../learning/icons.js'
import { trackRoute } from '../learning/my-tracks-page.js'
import { tenure } from '../people/format.js'
import { loadPerson } from '../people/load.js'
import { loadOwnLinks, type OwnLinks } from '../quick-links/api.js'
import { quickLinksMessages } from '../quick-links/messages.js'
import { linksIn } from '../quick-links/own-links.js'
import { type JourneyView, loadJourney } from './api.js'
import {
  type Checkin,
  completeValues,
  lessonHref,
  loadBoth,
  type Question,
  scale,
  useCheckinForm,
} from './journey-page.js'
import { contentFacts } from './journey-tabs.js'
import type { JourneyContent, OwnJourney } from './journeys-api.js'
import { journeysMessages } from './journeys-messages.js'
import {
  contentMark,
  dayMonth,
  firstDaysEnd,
  ninetyDaysEnd,
  ownGroups,
  ownSummary,
  ownTitle,
} from './journeys-view.js'
import { messages } from './messages.js'
import { ownMilestones, type PendingTrack, pendingTracks } from './own-history.js'
import { clock, dayLabel, localDate } from './view.js'
import './phone-journey.css'

const text = messages.journey
const mine = journeysMessages.mine
const t = text.phone

export const journeyRoute = '/me/journey'
export const checkinRoute = ({ requestId, key }: Pick<Checkin, 'requestId' | 'key'>) =>
  `${journeyRoute}/checkin/${encodeURIComponent(requestId)}/${encodeURIComponent(key)}`

const shownAtFirst = 3
const lowered = (line: string) => line.charAt(0).toLocaleLowerCase('pt-BR') + line.slice(1)
const inLine = (facts: string) => facts.replaceAll(' · ', ', ')

function More<T>({
  items,
  keep = shownAtFirst,
  label,
  children,
}: {
  items: readonly T[]
  keep?: number
  label: (total: number) => string
  children: (item: T) => ReactNode
}) {
  const [all, setAll] = useState(false)
  const short = !all && items.length > keep
  return (
    <ul className="phn-rows jn-rows">
      {(short ? items.slice(0, keep - 1) : items).map(children)}
      {short ? (
        <li>
          <button
            type="button"
            className="phn-row jn-more"
            aria-expanded={false}
            onClick={() => {
              haptic('tap')
              setAll(true)
            }}
          >
            <span className="phn-row-text">
              <span className="phn-row-title">{label(items.length)}</span>
            </span>
          </button>
        </li>
      ) : null}
    </ul>
  )
}

function ContentRow({ content, today }: { content: JourneyContent; today: string }) {
  const { state, title, completedOn } = content
  const facts = inLine(contentFacts(content))
  const body = (detail: string) => (
    <span className="phn-row-text is-whole">
      <span className="phn-row-title">{title}</span>
      <span className="phn-row-detail">{detail}</span>
    </span>
  )
  if (state === 'locked')
    return (
      <li>
        <div className="phn-row">
          <LockSimple aria-hidden="true" />
          {body(`${facts}, ${lowered(contentMark(content).label)}`)}
        </div>
      </li>
    )
  const seen = state === 'done'
  const when =
    completedOn === today
      ? t.seenToday
      : completedOn
        ? interpolate(t.seenOn, { date: dayMonth(completedOn) })
        : t.seen
  return (
    <li>
      <Link className="phn-row" to={lessonHref(content)}>
        {seen ? (
          <CheckCircle className="jn-seen" weight="fill" aria-hidden="true" />
        ) : (
          <KindIcon kind={content.kind} />
        )}
        {body(seen ? `${facts}, ${when}` : facts)}
        <CaretRight className="phn-row-go" weight="bold" aria-hidden="true" />
      </Link>
    </li>
  )
}

function Contents({
  id,
  title,
  until,
  contents,
  today,
  children,
}: {
  id: string
  title: string
  until?: string
  contents: readonly JourneyContent[]
  today: string
  children?: ReactNode
}) {
  if (contents.length === 0 && !children) return null
  return (
    <PhoneGroup
      id={`jn-${id}`}
      title={title}
      aside={until ? <span className="jn-until">{until}</span> : null}
    >
      <ul className="phn-rows jn-rows">
        {contents.map((content) => (
          <ContentRow key={`${content.trackId}-${content.lessonId}`} content={content} today={today} />
        ))}
        {children}
      </ul>
    </PhoneGroup>
  )
}

function Talks({ own }: { own: OwnJourney }) {
  const who = own.leader
    ? interpolate(mine.conversationDetail, { leader: own.leader.split(/\s+/)[0] ?? own.leader })
    : mine.conversationNoLeader
  return own.conversations.map(({ day, dueOn, answered }) => (
    <li key={day}>
      <div className="phn-row">
        <ChatsCircle aria-hidden="true" />
        <span className="phn-row-text is-whole">
          <span className="phn-row-title">{interpolate(mine.conversation, { day })}</span>
          <span className="phn-row-detail">
            {`${who}, ${answered ? lowered(mine.answered) : dayMonth(dueOn)}`}
          </span>
        </span>
      </div>
    </li>
  ))
}

function Agenda({ agenda }: { agenda: OwnJourney['agenda'] }) {
  if (agenda.length === 0) return null
  return (
    <PhoneGroup id="jn-agenda" title={mine.agenda}>
      <ul className="phn-rows">
        {agenda.map(({ key, title, startsAt, host }) => (
          <li key={key}>
            <PhoneRow
              whole
              title={title}
              detail={[
                dayLabel(localDate(startsAt)),
                clock(startsAt),
                host ? interpolate(mine.with, { name: host }) : null,
              ]
                .filter(Boolean)
                .join(', ')}
            />
          </li>
        ))}
      </ul>
    </PhoneGroup>
  )
}

function Seen({ contents, today }: { contents: readonly JourneyContent[]; today: string }) {
  if (contents.length === 0) return null
  return (
    <PhoneGroup id="jn-seen" title={mine.done} count={contents.length}>
      <More items={contents} label={(total) => interpolate(t.seeAll, { total })}>
        {(content) => (
          <ContentRow key={`${content.trackId}-${content.lessonId}`} content={content} today={today} />
        )}
      </More>
    </PhoneGroup>
  )
}

function Received({ messages: received }: { messages: JourneyView['messages'] }) {
  const [openKey, setOpenKey] = useState<string | null>(null)
  if (received.length === 0) return null
  const open = received.find(({ key }) => key === openKey)
  return (
    <PhoneGroup id="jn-received" title={text.messagesTitle} count={received.length}>
      <More items={received.toReversed()} label={(total) => interpolate(t.seeEvery, { total })}>
        {({ key, name, sentAt }) => (
          <li key={key}>
            <PhoneRow
              whole
              title={name}
              detail={formatCalendarDate(sentAt.slice(0, 10), 'long')}
              onOpen={() => setOpenKey(key)}
            />
          </li>
        )}
      </More>
      <Dialog open={open !== undefined} onClose={() => setOpenKey(null)} title={open?.name ?? ''}>
        <p className="phn-sheet-text jn-message e-copyable">{open?.text}</p>
      </Dialog>
    </PhoneGroup>
  )
}

function History({ profile }: { profile: Profile }) {
  const milestones = ownMilestones(profile)
  if (milestones.length === 0) return null
  return (
    <PhoneGroup id="jn-history" title={text.history.title} count={milestones.length}>
      <More items={milestones} label={(total) => interpolate(t.seeEvery, { total })}>
        {({ id, date, text: line }) => (
          <li key={id}>
            <PhoneRow whole title={inLine(line)} detail={formatCalendarDate(date, 'long')} />
          </li>
        )}
      </More>
    </PhoneGroup>
  )
}

function Pending({ tracks }: { tracks: readonly PendingTrack[] }) {
  if (tracks.length === 0) return null
  return (
    <PhoneGroup id="jn-pending" title={text.history.pending} count={tracks.length}>
      <ul className="phn-rows">
        {tracks.map(({ id, title, detail }) => (
          <li key={id}>
            <PhoneRow title={title} detail={detail} to={trackRoute(id)} />
          </li>
        ))}
      </ul>
    </PhoneGroup>
  )
}

function Links({ own }: { own: OwnLinks | null }) {
  const links = linksIn(own, 'journey')
  if (links.length === 0) return null
  return (
    <PhoneGroup id="jn-links" title={quickLinksMessages.journey}>
      <ul className="phn-rows">
        {links.map(({ id, title, note, url }) => (
          <li key={id}>
            <a className="phn-row" href={url} target="_blank" rel="noreferrer noopener">
              <span className="phn-row-text is-whole">
                <span className="phn-row-title">{title}</span>
                {note ? <span className="phn-row-detail">{note}</span> : null}
              </span>
              <span className="e-visually-hidden">{quickLinksMessages.newTab}</span>
              <ArrowSquareOut className="phn-row-go" weight="bold" aria-hidden="true" />
            </a>
          </li>
        ))}
      </ul>
    </PhoneGroup>
  )
}

function CheckinLead({ checkin, questions }: { checkin: Checkin; questions: readonly Question[] }) {
  const id = `jn-${checkin.key}`
  return (
    <section className="phn-lead" aria-labelledby={id}>
      <p className="phn-lead-topic">
        <StatusDot status="warn" />
        {t.waiting}
      </p>
      <h2 className="phn-lead-title" id={id}>
        {checkin.name}
      </h2>
      <p className="phn-lead-text">{plural(questions.length, t.questions)}</p>
      <ButtonLink variant="primary" to={checkinRoute(checkin)}>
        {t.answer}
      </ButtonLink>
    </section>
  )
}

const sentence = (line: string) => line.replace(/\.$/, '')

function Head({
  own,
  today,
  startDate,
}: {
  own: OwnJourney | null
  today: string
  startDate: string | null
}) {
  if (own && (own.phase !== null || startDate === null)) {
    const total = own.contents.length
    const greeting = ownTitle(own, today)
    if (own.phase === 'before' || total === 0)
      return (
        <div className="jn-head">
          <h2>{greeting}</h2>
          {own.phase ? <p>{ownSummary(own)}</p> : null}
        </div>
      )
    const done = own.contents.filter(({ state }) => state === 'done').length
    const seen = sentence(interpolate(mine.seen, { seen: done, total }))
    return (
      <div className="jn-head">
        {own.phase ? <p>{greeting}</p> : null}
        <h2>{seen}</h2>
        <PhoneMeter label={seen} done={done} total={total} />
        <p>
          {ownSummary(own)
            .slice(seen.length + 1)
            .trim()}
        </p>
      </div>
    )
  }
  if (!startDate) return null
  const contents = own?.contents ?? []
  const done = contents.every(({ state }) => state === 'done')
  return (
    <div className="jn-head">
      <h2>{interpolate(t.tenure, { time: tenure(startDate, today) })}</h2>
      <p>{interpolate(t.since, { date: formatCalendarDate(startDate, 'long') })}</p>
      {own && contents.length > 0 ? (
        <p>{done ? plural(contents.length, t.allSeen) : ownSummary(own)}</p>
      ) : null}
    </div>
  )
}

export function JourneyParts({
  journey,
  own = null,
  today = localDate(new Date()),
  links = null,
  profile = null,
  pending = [],
}: {
  journey: JourneyView
  own?: OwnJourney | null
  today?: string
  links?: OwnLinks | null
  profile?: Profile | null
  pending?: readonly PendingTrack[]
}) {
  const settled = own?.phase == null ? profile : null
  const person = settled?.person
  const startDate = person && !person.arriving ? person.startDate : null
  const groups = own ? ownGroups(own, today) : null
  const now = groups ? [groups.next, ...groups.now].filter((content) => content !== null) : []
  const start = own?.startDate ?? null
  const nothing =
    settled === null &&
    !own?.phase &&
    !own?.contents.length &&
    !own?.agenda.length &&
    journey.checkins.length === 0 &&
    journey.messages.length === 0 &&
    linksIn(links, 'journey').length === 0
  if (nothing) return <PhoneEmpty icon={Handshake} title={text.empty.title} text={text.empty.text} />
  return (
    <IconContext.Provider value={{ weight: 'bold' }}>
      <Head own={own} today={today} startDate={startDate} />
      {journey.checkins.map((checkin) => (
        <CheckinLead
          key={`${checkin.requestId}-${checkin.key}`}
          checkin={checkin}
          questions={journey.questions}
        />
      ))}
      {settled ? <Pending tracks={pending} /> : null}
      <Contents
        id="now"
        title={own?.phase === 'first_days' ? mine.today : mine.now}
        contents={now}
        today={today}
      />
      {own ? <Agenda agenda={own.agenda} /> : null}
      {groups && start ? (
        <Contents
          id="week"
          title={interpolate(mine.week, { date: dayMonth(firstDaysEnd(start)) })}
          contents={groups.week}
          today={today}
        />
      ) : null}
      {own?.phase && groups && start ? (
        <Contents
          id="later"
          title={mine.later}
          until={interpolate(mine.laterUntil, { date: dayMonth(ninetyDaysEnd(start)) })}
          contents={groups.later}
          today={today}
        >
          {own.conversations.length > 0 ? <Talks own={own} /> : null}
        </Contents>
      ) : null}
      <Seen contents={groups?.done ?? []} today={today} />
      <Received messages={journey.messages} />
      {settled ? <History profile={settled} /> : null}
      <Links own={links} />
    </IconContext.Provider>
  )
}

function Loading() {
  return (
    <p className="e-visually-hidden" role="status">
      {text.loading}
    </p>
  )
}

function JourneyBones() {
  return (
    <div className="phn-bones" aria-hidden="true">
      <div className="jn-head">
        <Bone width="66%" height={20} />
        <Bone width="82%" height={13} />
      </div>
      {[3, 2].map((rows) => (
        <div key={rows}>
          <div className="phn-group-title">
            <Bone width="124px" height={16} />
          </div>
          {['58%', '72%', '64%'].slice(0, rows).map((width) => (
            <div key={width} className="phn-row">
              <span className="phn-row-text">
                <Bone width={width} height={15} />
                <Bone width="38%" height={11} />
              </span>
            </div>
          ))}
        </div>
      ))}
    </div>
  )
}

export function PhoneJourneyPage() {
  const session = useSession()
  const resource = useResource(loadBoth, { live: true })
  const links = useResource(loadOwnLinks)
  const loadSelf = useCallback(
    (signal: AbortSignal) => loadPerson(session.person.id, session, signal),
    [session],
  )
  const profile = useResource(loadSelf)
  const learning = useResource(loadMine)
  return (
    <>
      <PageHeader title={text.title} />
      {resource.status === 'error' ? (
        <PhoneTrouble {...text.failure} onRetry={() => resource.retry?.()} />
      ) : resource.status === 'ready' && profile.status !== 'loading' ? (
        <JourneyParts
          journey={resource.data.journey}
          own={resource.data.own}
          links={links.status === 'ready' ? links.data : null}
          profile={profile.status === 'ready' ? profile.data : null}
          pending={learning.status === 'ready' ? pendingTracks(learning.data.tracks) : []}
        />
      ) : (
        <>
          <Loading />
          <JourneyBones />
        </>
      )}
    </>
  )
}

export function PhoneCheckinForm({
  checkin,
  questions,
  onSent,
  fetcher,
}: {
  checkin: Checkin
  questions: Question[]
  onSent: () => void
  fetcher?: typeof fetch
}) {
  const { values, rate, note, setNote, state, submit } = useCheckinForm({
    checkin,
    questions,
    onSent,
    fetcher,
  })
  const ready = completeValues(questions, values)
  return (
    <form className="phn-form jn-checkin" onSubmit={submit} noValidate>
      {questions.map(({ key, kind, text: question }) =>
        kind === 'scale' ? (
          <div key={key} className="jn-scale">
            <RadioGroup
              label={question}
              look="plain"
              className="jn-rates"
              name={`${checkin.key}-${key}`}
              value={values[key] === undefined ? null : String(values[key])}
              onChange={(value) => {
                haptic('pick')
                rate(key, Number(value))
              }}
              options={scale.map((value) => ({
                value,
                label: value,
                'aria-label':
                  value === scale[0]
                    ? `${value}, ${t.ends.low}`
                    : value === scale.at(-1)
                      ? `${value}, ${t.ends.high}`
                      : undefined,
              }))}
            />
            <p className="jn-ends" aria-hidden="true">
              <span>{t.ends.low}</span>
              <span>{t.ends.high}</span>
            </p>
          </div>
        ) : (
          <GrowingField
            key={key}
            label={question}
            value={note}
            max={2000}
            placeholder={text.checkin.open}
            onChange={setNote}
          />
        ),
      )}
      <p className="phn-form-note">{text.checkin.lead}</p>
      <div className="phn-send">
        {state === 'missing' || state === 'failed' ? (
          <p className="e-field-error" role="alert">
            {state === 'missing' ? text.checkin.missing : text.checkin.failed}
          </p>
        ) : null}
        <Button type="submit" variant="primary" disabled={!ready || state === 'sending'}>
          {state === 'sending' ? text.checkin.sending : text.checkin.send}
        </Button>
      </div>
    </form>
  )
}

export function PhoneCheckinPage() {
  const { requestId = '', checkinKey = '' } = useParams()
  const resource = useResource(loadJourney)
  const notify = usePhoneNotice()
  const goBack = useGoBack(journeyRoute)
  if (resource.status === 'ready') {
    const { checkins, questions } = resource.data
    const checkin = checkins.find((item) => item.requestId === requestId && item.key === checkinKey)
    if (!checkin) return <Navigate replace to={journeyRoute} />
    return (
      <>
        <PageHeader title={checkin.name} />
        <PhoneCheckinForm
          checkin={checkin}
          questions={questions}
          onSent={() => {
            haptic('done')
            announceChange()
            notify({ text: text.checkin.sent, tone: 'ok' })
            goBack()
          }}
        />
      </>
    )
  }
  return (
    <>
      <PageHeader title={t.checkin} />
      {resource.status === 'error' ? (
        <PhoneTrouble {...text.failure} onRetry={() => resource.retry?.()} />
      ) : (
        <>
          <Loading />
          <div className="phn-bones phn-form" aria-hidden="true">
            {['84%', '76%', '58%'].map((width) => (
              <div key={width} className="jn-scale">
                <Bone width={width} height={16} />
                <Bone width="100%" height={48} />
              </div>
            ))}
            <Bone width="62%" height={16} />
            <Bone width="100%" height={104} />
          </div>
        </>
      )}
    </>
  )
}
