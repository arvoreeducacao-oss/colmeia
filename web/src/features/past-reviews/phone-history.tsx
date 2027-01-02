import { type ReactNode, useMemo } from 'react'
import { useParams } from 'react-router'
import { type Resource, useResource } from '../../api/use-resource.js'
import { isMissing, OutsideTeam } from '../../app/team-scope.js'
import { formatCalendarDate, interpolate, plural } from '../../i18n/format.js'
import { haptic } from '../../phone/app-bridge.js'
import { PhoneEmpty } from '../../phone/empty.js'
import { PhoneLoading } from '../../phone/loading.js'
import { PhonePick } from '../../phone/pick.js'
import { PhoneRow } from '../../phone/rows.js'
import { PhoneSearch } from '../../phone/search.js'
import { PhoneTrouble } from '../../phone/trouble.js'
import { useSession } from '../../session/session-context.js'
import { PageHeader } from '../../shell/page-header.js'
import { Avatar } from '../../ui/avatar.js'
import { Bone } from '../../ui/bone.js'
import { ButtonLink } from '../../ui/button.js'
import { ClockCounterClockwiseIcon } from '../../ui/icons.js'
import { useUrlFilters } from '../../ui/list-link.js'
import { matches } from '../../ui/listbox.js'
import { RadioGroup } from '../../ui/radio-group.js'
import { withKeys } from '../hiring-history/format.js'
import { followsAllCycles } from '../reviews/performance-api.js'
import {
  loadFeedback,
  loadReview,
  type PastArea,
  type PastFeedback,
  type PastFeedbackDetail,
  type PastOverview,
  type PastReview,
  type PastReviewDetail,
} from './api.js'
import { feedbacksSummary, ownFeedbackTitle, reviewsSummary, reviewWhen, tabsOf } from './history-page.js'
import { messages } from './messages.js'
import { areas, formatRange, isEmpty, oneDecimal, reviewState, useOverview } from './parts.js'

const own = messages.phone
const route = areas.mine.path
const teamRoute = areas.team.path
const byNewest = (a: PastReview, b: PastReview) => reviewWhen(b).localeCompare(reviewWhen(a))

function ReviewRows({ reviews }: { reviews: readonly PastReview[] }) {
  return (
    <ul className="phn-rows">
      {reviews.toSorted(byNewest).map(({ id, cycle }) => (
        <li key={id}>
          <PhoneRow
            whole
            title={cycle.name}
            detail={formatRange(cycle.startsOn, cycle.endsOn)}
            to={`${route}/reviews/${id}`}
          />
        </li>
      ))}
    </ul>
  )
}

function FeedbackRows({ feedbacks, readerId }: { feedbacks: readonly PastFeedback[]; readerId: string }) {
  return (
    <ul className="phn-rows">
      {feedbacks
        .toSorted((a, b) => b.givenOn.localeCompare(a.givenOn))
        .map((feedback) => (
          <li key={feedback.id}>
            <PhoneRow
              title={ownFeedbackTitle(feedback, readerId)}
              detail={interpolate(feedback.hasText ? own.withText : own.noText, {
                kind: messages.kind[feedback.kind],
                date: formatCalendarDate(feedback.givenOn, 'long'),
              })}
              to={feedback.hasText ? `${route}/feedbacks/${feedback.id}` : undefined}
            />
          </li>
        ))}
    </ul>
  )
}

export function HistoryView({ data, readerId }: { data: PastOverview; readerId: string }) {
  const [filters, change] = useUrlFilters({ tab: '', kind: '' })
  const tabs = tabsOf(data).filter(({ id }) => id !== 'surveys')
  const tab = tabs.find(({ id }) => id === filters.tab)?.id ?? tabs[0]?.id ?? 'reviews'
  const kinds = [...new Set(data.feedbacks.map(({ kind }) => kind))]
  const kind = kinds.find((candidate) => candidate === filters.kind)
  const feedbacks = data.feedbacks.filter((feedback) => !kind || feedback.kind === kind)
  return (
    <>
      <p className="phn-summary">
        {tab === 'reviews' ? reviewsSummary(data.reviews) : feedbacksSummary(feedbacks)}
      </p>
      <div className="hy-bar">
        {tabs.length > 1 ? (
          <RadioGroup
            label={messages.tabs.label}
            hideLabel
            look="plain"
            className="phn-seg is-wide"
            options={tabs.map(({ id, label }) => ({ value: id, label }))}
            value={tab}
            onChange={(next) => {
              haptic('pick')
              change({ tab: next, kind: '' })
            }}
          />
        ) : null}
        {tab === 'feedbacks' && kinds.length > 1 ? (
          <PhonePick
            label={messages.filters.kind}
            options={[
              { value: '', label: messages.filters.allKinds },
              ...kinds.map((value) => ({ value, label: messages.kind[value] })),
            ]}
            value={kind ?? ''}
            onChange={(next) => change({ kind: next })}
          />
        ) : null}
      </div>
      {tab === 'reviews' ? (
        <ReviewRows reviews={data.reviews} />
      ) : (
        <FeedbackRows feedbacks={feedbacks} readerId={readerId} />
      )}
    </>
  )
}

export function TeamHistoryView({ reviews }: { reviews: readonly PastReview[] }) {
  const [filters, change] = useUrlFilters({ q: '', cycle: '' })
  const sorted = reviews.toSorted(byNewest)
  const cycles = [...new Map(sorted.map(({ cycle }) => [String(cycle.id), cycle.name]))]
  const cycle = cycles.find(([id]) => id === filters.cycle)?.[0] ?? ''
  const shown = sorted.filter(
    (review) => (!cycle || String(review.cycle.id) === cycle) && matches(review.person.name, filters.q),
  )
  return (
    <>
      <p className="phn-summary">{reviewsSummary(reviews)}</p>
      <div className="hy-bar">
        <PhoneSearch label={messages.filters.person} value={filters.q} onChange={(q) => change({ q })} />
        {cycles.length > 1 ? (
          <PhonePick
            label={messages.filters.cycle}
            options={[
              { value: '', label: messages.filters.allCycles },
              ...cycles.map(([value, label]) => ({ value, label })),
            ]}
            value={cycle}
            onChange={(next) => change({ cycle: next })}
          />
        ) : null}
      </div>
      {shown.length === 0 ? (
        <p className="mbr-none" role="status">
          {messages.empty.noMatch}
        </p>
      ) : null}
      <ul className="phn-rows with-photos">
        {shown.map((review) => (
          <li key={review.id}>
            <PhoneRow
              whole
              leading={<Avatar name={review.person.name} personId={review.person.id} />}
              title={review.person.name}
              detail={interpolate(own.cycleState, {
                cycle: review.cycle.name,
                state: reviewState(review).toLowerCase(),
              })}
              to={`${teamRoute}/reviews/${review.id}`}
            />
          </li>
        ))}
      </ul>
    </>
  )
}

function ListBones({ people = false }: { people?: boolean }) {
  return (
    <PhoneLoading label={messages.loading}>
      <div className="phn-bones" aria-hidden="true">
        <p className="phn-summary">
          <Bone width="62%" height={13} />
        </p>
        <div className="hy-bar">
          <Bone width="100%" height={people ? 48 : 44} />
          {people ? <Bone width="100%" height={48} /> : null}
        </div>
        {['54%', '48%', '60%'].map((width) => (
          <div key={width} className="phn-row">
            {people ? <Bone className="phn-bone-photo" /> : null}
            <span className="phn-row-text">
              <Bone width={width} height={15} />
              <Bone width="66%" height={11} />
            </span>
          </div>
        ))}
      </div>
    </PhoneLoading>
  )
}

export function PhoneHistoryPage() {
  const readerId = useSession().person.id
  const resource = useOverview('mine')
  return (
    <>
      <PageHeader title={messages.title} />
      {resource.status === 'loading' ? <ListBones /> : null}
      {resource.status === 'error' ? (
        <PhoneTrouble {...messages.error} onRetry={() => resource.retry?.()} />
      ) : null}
      {resource.status === 'ready' ? (
        isEmpty(resource.data) ? (
          <PhoneEmpty icon={ClockCounterClockwiseIcon} {...messages.empty.mine} />
        ) : (
          <HistoryView data={resource.data} readerId={readerId} />
        )
      ) : null}
    </>
  )
}

export function PhoneTeamHistoryPage() {
  const resource = useOverview('team')
  return (
    <>
      <PageHeader title={messages.title} />
      {resource.status === 'loading' ? <ListBones people /> : null}
      {resource.status === 'error' ? (
        <PhoneTrouble {...messages.error} onRetry={() => resource.retry?.()} />
      ) : null}
      {resource.status === 'ready' ? (
        resource.data.reviews.length === 0 ? (
          <PhoneEmpty icon={ClockCounterClockwiseIcon} {...messages.empty.team} />
        ) : (
          <TeamHistoryView reviews={resource.data.reviews} />
        )
      ) : null}
    </>
  )
}

function averageLabel({ scaleMax, zone }: PastReviewDetail['result']): string {
  const average = scaleMax ? interpolate(own.averageOf, { max: scaleMax }) : own.average
  return zone ? interpolate(own.averageZone, { average, zone: zone.toLowerCase() }) : average
}

export function PastReviewView({ review }: { review: PastReviewDetail }) {
  const { person, cycle, result } = review
  const { average, criteria } = result
  return (
    <article>
      <header className="mbr-hero">
        <Avatar name={person.name} personId={person.id} size="lg" />
        <div>
          <h2 className="hy-name">{person.name}</h2>
          <p className="phn-own-position">{formatRange(cycle.startsOn, cycle.endsOn)}</p>
        </div>
      </header>
      <dl className="hy-numbers">
        {average === null ? null : (
          <div>
            <dt>{averageLabel(result)}</dt>
            <dd>{oneDecimal(average)}</dd>
          </div>
        )}
        <div>
          <dt>{plural(criteria.length, own.questions)}</dt>
          <dd>{criteria.length}</dd>
        </div>
      </dl>
      <ol className="rv-criteria hy-criteria">
        {withKeys(criteria, ({ name }) => name).map(({ key, item: criterion }) => {
          const scores = [
            { part: 'self', text: own.self, score: criterion.self },
            { part: 'leader', text: own.leader, score: criterion.leader },
            { part: 'mean', text: own.mean, score: criterion.average },
          ].flatMap(({ part, text, score }) =>
            score === null ? [] : [{ part, text: interpolate(text, { score: oneDecimal(score) }) }],
          )
          return (
            <li key={key}>
              <h3>{criterion.name}</h3>
              {scores.length > 0 ? (
                <p className="hy-scores">{capitalized(scores.map(({ text }) => text).join(', '))}</p>
              ) : null}
              {criterion.detail ? <p className="rv-said">{criterion.detail}</p> : null}
              {withKeys(criterion.comments, ({ text }) => text).map(({ key: at, item: comment }) => (
                <div key={at}>
                  <p className="rv-said e-copyable">{comment.text}</p>
                  {comment.author === undefined ? null : (
                    <p className="hy-author">{comment.author ?? messages.review.noAuthor}</p>
                  )}
                </div>
              ))}
            </li>
          )
        })}
      </ol>
    </article>
  )
}

const capitalized = (text: string) => `${text.charAt(0).toUpperCase()}${text.slice(1)}`

export function feedbackHeading({ giver, receiver }: PastFeedbackDetail, readerId: string) {
  if (receiver.id !== readerId)
    return { person: receiver, title: interpolate(own.toOther, { name: receiver.name }) }
  return giver
    ? { person: giver, title: interpolate(own.fromTo, { name: giver.name }) }
    : { person: { id: null, name: messages.anonymous }, title: own.anonymousTo }
}

export function PastFeedbackView({ feedback, readerId }: { feedback: PastFeedbackDetail; readerId: string }) {
  const { person, title } = feedbackHeading(feedback, readerId)
  return (
    <article>
      <header className="mbr-hero">
        <Avatar name={person.name} personId={person.id} size="lg" />
        <div>
          <h2 className="hy-title">{title}</h2>
          <p className="phn-own-position">
            {interpolate(own.withText, {
              kind: messages.kind[feedback.kind],
              date: formatCalendarDate(feedback.givenOn, 'long'),
            })}
          </p>
        </div>
      </header>
      <p className={feedback.text ? 'hy-text e-copyable' : 'hy-text is-empty'}>
        {feedback.text ?? messages.feedback.noText}
      </p>
    </article>
  )
}

function DetailBones() {
  return (
    <PhoneLoading label={messages.loading}>
      <div className="phn-bones" aria-hidden="true">
        <div className="mbr-hero">
          <Bone className="mbr-bone-photo" />
          <div>
            <Bone width="148px" height={18} />
            <Bone width="196px" height={12} />
          </div>
        </div>
        <div className="hy-text hy-bone">
          <Bone width="100%" height={13} />
          <Bone width="92%" height={13} />
          <Bone width="58%" height={13} />
        </div>
      </div>
    </PhoneLoading>
  )
}

function Missing({ area }: { area: PastArea }) {
  const { id = '' } = useParams()
  return (
    <OutsideTeam
      follows={(viewer) => area === 'team' && followsAllCycles(viewer)}
      to={`${areas.all.path}/reviews/${encodeURIComponent(id)}`}
    >
      <PhoneEmpty
        icon={ClockCounterClockwiseIcon}
        {...messages.missing}
        action={<ButtonLink to={areas[area].path}>{messages.back}</ButtonLink>}
      />
    </OutsideTeam>
  )
}

function Detail<T>({
  area = 'mine',
  resource,
  title,
  children,
}: {
  area?: PastArea
  resource: Resource<T>
  title: string
  children: (data: T) => ReactNode
}) {
  return (
    <>
      <PageHeader title={title} />
      {resource.status === 'loading' ? <DetailBones /> : null}
      {resource.status === 'ready' ? children(resource.data) : null}
      {resource.status !== 'error' ? null : isMissing(resource) ? (
        <Missing area={area} />
      ) : (
        <PhoneTrouble {...messages.error} onRetry={() => resource.retry?.()} />
      )}
    </>
  )
}

export function PhonePastReviewPage({ area }: { area: 'mine' | 'team' }) {
  const { id = '' } = useParams()
  const resource = useResource(useMemo(() => loadReview(id, area), [id, area]))
  return (
    <Detail
      area={area}
      resource={resource}
      title={resource.status === 'ready' ? resource.data.cycle.name : messages.title}
    >
      {(review) => <PastReviewView review={review} />}
    </Detail>
  )
}

export function PhonePastFeedbackPage() {
  const { id = '' } = useParams()
  const readerId = useSession().person.id
  const resource = useResource(useMemo(() => loadFeedback(id, 'mine'), [id]))
  return (
    <Detail resource={resource} title={messages.columns.feedback}>
      {(feedback) => <PastFeedbackView feedback={feedback} readerId={readerId} />}
    </Detail>
  )
}
