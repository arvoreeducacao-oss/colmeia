import { Check, X } from '@phosphor-icons/react'
import { useCallback } from 'react'
import { useParams } from 'react-router'
import { ApiError } from '../../api/fetch-json.js'
import { useResource } from '../../api/use-resource.js'
import { interpolate, plural } from '../../i18n/format.js'
import { haptic } from '../../phone/app-bridge.js'
import { BarSlot } from '../../phone/bar-slot.js'
import { PhoneEmpty } from '../../phone/empty.js'
import { HelpSheet } from '../../phone/help-sheet.js'
import { PhoneLoading } from '../../phone/loading.js'
import { PhoneGroup, PhoneRow } from '../../phone/rows.js'
import { PhoneTrouble } from '../../phone/trouble.js'
import { leadsSomeone } from '../../session/session.js'
import { useSession } from '../../session/session-context.js'
import { messages as shellMessages } from '../../shell/messages.js'
import { useOpensInPeopleOps } from '../../shell/nav-context.js'
import { PageHeader } from '../../shell/page-header.js'
import { AiMark } from '../../ui/ai.js'
import { ChatsIcon } from '../../ui/bar-icons.js'
import { Bone } from '../../ui/bone.js'
import { ArrowSquareOutIcon, LockSimpleIcon, WarningCircleIcon } from '../../ui/icons.js'
import { RadioGroup } from '../../ui/radio-group.js'
import {
  type Conversation,
  type FeedbackCriterion,
  loadConversation,
  loadLeaders,
  loadMine,
  type Mine,
  periodKeys,
} from './api.js'
import { messages } from './messages.js'
import { usePeriod } from './parts.js'
import {
  clock,
  conversationTitle,
  firstName,
  hourOf,
  joinNames,
  relativeDay,
  scoreText,
  timeZone,
} from './view.js'
import './phone-conversations.css'

const m = messages.mine
const c = messages.conversation
const t = messages.phone

type Feedback = Conversation['feedbacks'][number]

const weekday = new Intl.DateTimeFormat('pt-BR', { weekday: 'long', timeZone })
const dayMonth = new Intl.DateTimeFormat('pt-BR', { day: 'numeric', month: 'short', timeZone })
const near = new Set(['hoje', 'ontem'])

export function spokenDay(iso: string, now: Date = new Date()): string {
  const day = relativeDay(iso, now)
  if (near.has(day)) return day
  const date = new Date(iso)
  return /\d/.test(day)
    ? dayMonth.format(date).replaceAll('.', '')
    : (weekday.format(date).split('-')[0] ?? day)
}

const opened = (line: string) => line.charAt(0).toUpperCase() + line.slice(1)

const momentOf = (heldAt: string, minutes: number | null, now?: Date) =>
  [
    spokenDay(heldAt, now),
    hourOf(heldAt),
    minutes === null ? null : interpolate(m.minutes, { count: minutes }),
  ].filter(Boolean)

function ConversationRow({ item, now }: { item: Mine['conversations'][number]; now?: Date }) {
  const score = scoreText(item.score)
  const facts = momentOf(item.heldAt, item.minutes, now)
  return (
    <li>
      <PhoneRow
        title={conversationTitle(item.kind, item.with)}
        detail={[...facts, item.role === 'led' ? m.led : null].filter(Boolean).join(', ')}
        aside={<span className={score ? 'cv-score' : 'cv-score is-empty'}>{score ?? m.noScore}</span>}
        to={`/me/conversations/${encodeURIComponent(item.id)}`}
      />
    </li>
  )
}

export function ConversationList({ data, now }: { data: Mine; now?: Date }) {
  if (data.conversations.length === 0)
    return <PhoneEmpty icon={ChatsIcon} title={m.empty.title} text={m.empty.text} />
  return (
    <>
      <PhoneGroup
        id="cv-list"
        title={t.list}
        count={data.conversations.length}
        aside={
          <>
            <HelpSheet label={t.helpLabel} text={t.help} />
            <span className="cv-unit">{t.unit}</span>
          </>
        }
      >
        <ul className="phn-rows">
          {data.conversations.map((item) => (
            <ConversationRow key={item.id} item={item} now={now} />
          ))}
        </ul>
      </PhoneGroup>
      <p className="cv-note">{m.sealed}</p>
    </>
  )
}

export function LeadershipRows({ leads, count, away }: { leads: boolean; count: number; away: boolean }) {
  if (!leads && count === 0) return null
  return (
    <ul className="phn-rows cv-more">
      {leads ? (
        <li>
          <PhoneRow title={m.leaders.self} to="/me/leadership" />
        </li>
      ) : null}
      {count > 0 ? (
        <li>
          <PhoneRow
            whole
            title={plural(count, m.leaders.others)}
            detail={away ? shellMessages.seeInPeopleOps : null}
            to="/leadership"
          />
        </li>
      ) : null}
    </ul>
  )
}

function Leadership() {
  const session = useSession()
  const load = useCallback((signal: AbortSignal) => loadLeaders('15d', signal, 'team'), [])
  const resource = useResource(load)
  const away = useOpensInPeopleOps('/leadership')
  const count = resource.status === 'ready' ? resource.data.leaders.length : 0
  return <LeadershipRows leads={leadsSomeone(session)} count={count} away={away} />
}

function ListBones() {
  return (
    <div className="phn-bones" aria-hidden="true">
      <div className="phn-group-title">
        <Bone width="104px" height={16} />
      </div>
      {['64%', '52%', '68%', '58%'].map((width) => (
        <div key={width} className="phn-row">
          <span className="phn-row-text">
            <Bone width={width} height={15} />
            <Bone width="44%" height={11} />
          </span>
          <Bone width="28px" height={15} />
        </div>
      ))}
    </div>
  )
}

export function PhoneConversationsPage() {
  const [period, setPeriod] = usePeriod()
  const load = useCallback((signal: AbortSignal) => loadMine(period, signal), [period])
  const resource = useResource(load)
  return (
    <>
      <PageHeader title={m.title} />
      <div className="cv-period">
        <RadioGroup
          label={messages.periods.label}
          hideLabel
          look="plain"
          className="phn-seg is-wide"
          options={periodKeys.map((key) => ({ value: key, label: messages.periods[key] }))}
          value={period}
          onChange={(next) => {
            haptic('pick')
            setPeriod(next)
          }}
        />
      </div>
      {resource.status === 'ready' ? (
        <ConversationList data={resource.data} />
      ) : resource.status === 'error' ? (
        <PhoneTrouble {...messages.failure} onRetry={() => resource.retry?.()} />
      ) : (
        <PhoneLoading label={m.loading}>
          <ListBones />
        </PhoneLoading>
      )}
      <Leadership />
    </>
  )
}

const named = (criteria: readonly FeedbackCriterion[]) =>
  criteria.map(({ name }) => name.toLocaleLowerCase('pt-BR')).join(', ')

function criteriaLines(criteria: readonly FeedbackCriterion[]): string[] {
  const met = criteria.filter((criterion) => criterion.met)
  const missed = criteria.filter((criterion) => !criterion.met)
  return [
    met.length > 0 ? interpolate(t.met, { list: named(met) }) : null,
    missed.length > 0 ? interpolate(t.missed, { list: named(missed) }) : null,
  ].filter((line) => line !== null)
}

function explained(feedbacks: readonly Feedback[]): string {
  const details = new Map(
    feedbacks.flatMap(({ criteria }) =>
      criteria.flatMap(({ name, detail }) => (detail ? [[name, detail] as const] : [])),
    ),
  )
  return [...details].map(([name, detail]) => `${name}: ${detail.replace(/\.$/, '')}.`).join(' ')
}

function FeedbackItem({ feedback, viewerId }: { feedback: Feedback; viewerId: string }) {
  const { giver, receiver, at, criteria, quote, suggestion } = feedback
  const who =
    giver.id === viewerId
      ? interpolate(c.feedbackToOther, { receiver: firstName(receiver) })
      : receiver.id === viewerId
        ? interpolate(c.feedbackToYou, { giver: firstName(giver) })
        : interpolate(c.feedbackFrom, { giver: firstName(giver), receiver: firstName(receiver) })
  const where = at === null ? who : `${who}, ${interpolate(t.at, { time: clock(at) })}`
  return (
    <li className="cv-feedback">
      <figure className="e-copyable">
        <blockquote>{`“${quote}”`}</blockquote>
        <figcaption>{[`${opened(where)}.`, ...criteriaLines(criteria)].join(' ')}</figcaption>
      </figure>
      {suggestion ? (
        <div className="cv-better">
          <h3>
            <AiMark />
            {c.suggestion.replace(/:$/, '')}
          </h3>
          <p className="e-copyable">{suggestion}</p>
        </div>
      ) : null}
    </li>
  )
}

function Feedbacks({ feedbacks, viewerId }: { feedbacks: readonly Feedback[]; viewerId: string }) {
  if (feedbacks.length === 0) return null
  const help = explained(feedbacks)
  return (
    <PhoneGroup
      id="cv-feedbacks"
      title={c.feedbacksTitle}
      count={feedbacks.length}
      aside={help ? <HelpSheet label={t.criteriaLabel} text={help} /> : null}
    >
      <ul className="cv-feedbacks">
        {feedbacks.map((feedback) => (
          <FeedbackItem key={feedback.id} feedback={feedback} viewerId={viewerId} />
        ))}
      </ul>
    </PhoneGroup>
  )
}

function Rubric({ conversation }: { conversation: Conversation }) {
  const { criteria, kind, score, rubricVersion } = conversation
  return (
    <PhoneGroup
      id="cv-rubric"
      title={c.rubricTitle[kind]}
      aside={score === null ? null : <span className="phn-group-count">{scoreText(score)}</span>}
    >
      {criteria.length === 0 ? <p className="mbr-none">{c.noRubric}</p> : null}
      <ul className="phn-rows cv-checks">
        {criteria.map(({ key, name, met, note, at }) => (
          <li key={key}>
            <div className="phn-row">
              {met ? (
                <Check className="cv-met" weight="bold" role="img" aria-label={messages.leader.met} />
              ) : (
                <X weight="bold" role="img" aria-label={messages.leader.missed} />
              )}
              <span className="phn-row-text is-whole">
                <span className="phn-row-title">{name}</span>
                {note ? <span className="phn-row-detail">{note}</span> : null}
              </span>
              {at === null ? null : <span className="cv-at">{clock(at)}</span>}
            </div>
          </li>
        ))}
      </ul>
      {rubricVersion === null ? null : (
        <p className="cv-note">{opened(interpolate(c.rubricVersion, { version: rubricVersion }))}</p>
      )}
    </PhoneGroup>
  )
}

export function ConversationView({
  conversation,
  viewerId,
  now,
}: {
  conversation: Conversation
  viewerId: string
  now?: Date
}) {
  const { participants, agreements, link, heldAt, minutes } = conversation
  const names = [
    ...(participants.some(({ id }) => id === viewerId) ? [c.participants.you] : []),
    ...participants.filter(({ id }) => id !== viewerId).map(firstName),
  ]
  const facts = [...momentOf(heldAt, minutes, now), joinNames(names)].filter(Boolean)
  return (
    <>
      {link ? (
        <BarSlot>
          <a
            className="phn-glass"
            href={link}
            target="_blank"
            rel="noreferrer noopener"
            aria-label={`${c.original} ${t.newTab}`}
          >
            <ArrowSquareOutIcon weight="bold" aria-hidden="true" />
          </a>
        </BarSlot>
      ) : null}
      <p className="cv-when">{opened(facts.join(', '))}</p>
      <PhoneGroup id="cv-agreements" title={c.agreementsTitle} count={agreements.length || undefined}>
        {agreements.length === 0 ? (
          <p className="mbr-none">{c.noAgreements}</p>
        ) : (
          <ul className="cv-agreements e-copyable">
            {agreements.map((agreement) => (
              <li key={agreement}>{agreement}</li>
            ))}
          </ul>
        )}
      </PhoneGroup>
      <Feedbacks feedbacks={conversation.feedbacks} viewerId={viewerId} />
      <Rubric conversation={conversation} />
      <p className="cv-note">{`${c.sealed}.`}</p>
    </>
  )
}

function ConversationBones() {
  return (
    <div className="phn-bones" aria-hidden="true">
      <p className="cv-when">
        <Bone width="62%" height={13} />
      </p>
      <div className="phn-group-title">
        <Bone width="104px" height={16} />
      </div>
      <div className="cv-when">
        <Bone width="84%" height={14} />
      </div>
      <div className="phn-group-title">
        <Bone width="132px" height={16} />
      </div>
      {['58%', '70%', '64%', '52%'].map((width) => (
        <div key={width} className="phn-row">
          <Bone width="18px" height={18} />
          <span className="phn-row-text">
            <Bone width={width} height={15} />
          </span>
          <Bone width="36px" height={12} />
        </div>
      ))}
    </div>
  )
}

export function PhoneConversationPage() {
  const { conversationId = '' } = useParams()
  const session = useSession()
  const load = useCallback(
    (signal: AbortSignal) => loadConversation(conversationId, signal),
    [conversationId],
  )
  const resource = useResource(load)
  const viewerId = session.person.id
  if (resource.status === 'ready') {
    const { kind, participants } = resource.data
    return (
      <>
        <PageHeader
          title={conversationTitle(
            kind,
            participants.filter(({ id }) => id !== viewerId),
          )}
        />
        <ConversationView conversation={resource.data} viewerId={viewerId} />
      </>
    )
  }
  const status = resource.status === 'error' && resource.error instanceof ApiError ? resource.error.status : 0
  return (
    <>
      <PageHeader title={t.one} />
      {resource.status === 'loading' ? (
        <PhoneLoading label={c.loading}>
          <ConversationBones />
        </PhoneLoading>
      ) : status === 403 ? (
        <PhoneEmpty icon={LockSimpleIcon} title={c.forbidden.title} text={c.forbidden.text} />
      ) : status === 404 ? (
        <PhoneEmpty icon={WarningCircleIcon} title={c.missing.title} text={c.missing.text} />
      ) : (
        <PhoneTrouble {...messages.failure} onRetry={() => resource.retry?.()} />
      )}
    </>
  )
}
