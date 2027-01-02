import { useParams } from 'react-router'
import { useResource } from '../../api/use-resource.js'
import { formatCalendarDate, interpolate } from '../../i18n/format.js'
import { PhoneEmpty } from '../../phone/empty.js'
import { PhoneGroup, PhoneRow } from '../../phone/rows.js'
import { PhoneTrouble } from '../../phone/trouble.js'
import { PageHeader } from '../../shell/page-header.js'
import { Bone } from '../../ui/bone.js'
import { ButtonLink } from '../../ui/button.js'
import { TargetIcon } from '../../ui/icons.js'
import { StatusDot } from '../../ui/status-dot.js'
import { messages as pastMessages } from '../past-reviews/messages.js'
import { areas, formatRange, isEmpty, useOverview } from '../past-reviews/parts.js'
import type { MyReview, SelfReview } from './performance-api.js'
import { performanceMessages } from './performance-messages.js'
import { loadEverything } from './performance-mine-page.js'
import { levelName, ReadBones, ReadClosing, ReadCriteria } from './phone-read-review.js'
import { closedRoute, myReviewsRoute, selfRoute } from './review-routes.js'
import { criterionValue } from './self-review-draft.js'
import { pendingSelfReviews } from './self-review-pending.js'

const own = performanceMessages.phone
const text = performanceMessages.mine
const today = performanceMessages.today.own

const day = (moment: string) => formatCalendarDate(moment.slice(0, 10))

function ToSign({ review }: { review: SelfReview }) {
  return (
    <section className="phn-lead" aria-labelledby="rv-to-sign">
      <p className="phn-lead-topic">
        <StatusDot status="warn" />
        {interpolate(own.due, { date: formatCalendarDate(review.cycle.signBy) })}
      </p>
      <h2 className="phn-lead-title" id="rv-to-sign">
        {review.cycle.name}
      </h2>
      <p className="phn-lead-text">{review.suggestion ? today.draft : own.toWrite}</p>
      <ButtonLink variant="primary" to={selfRoute(review.id)}>
        {today.action}
      </ButtonLink>
    </section>
  )
}

function SelfGroup({
  id,
  title,
  reviews,
  detail,
}: {
  id: string
  title: string
  reviews: readonly SelfReview[]
  detail: (review: SelfReview) => string
}) {
  if (reviews.length === 0) return null
  return (
    <PhoneGroup id={id} title={title} count={reviews.length > 1 ? reviews.length : undefined}>
      <ul className="phn-rows">
        {reviews.map((review) => (
          <li key={review.id}>
            <PhoneRow whole title={review.cycle.name} detail={detail(review)} to={selfRoute(review.id)} />
          </li>
        ))}
      </ul>
    </PhoneGroup>
  )
}

export const signedText = (review: SelfReview) =>
  interpolate(performanceMessages.self.signed, { date: review.signedAt ? day(review.signedAt) : '' })

export function sortReviews(self: readonly SelfReview[], closed: readonly MyReview[]) {
  const withReview = new Set(closed.map(({ cycle }) => cycle.id))
  return {
    pending: pendingSelfReviews(self),
    signed: self.filter(({ status, cycle }) => status === 'signed' && !withReview.has(cycle.id)),
    missed: self.filter(({ status, cycle }) => status === 'to_sign' && cycle.status !== 'open'),
  }
}

export function ReviewsView({
  self,
  closed,
  history,
}: {
  self: readonly SelfReview[]
  closed: readonly MyReview[]
  history: boolean
}) {
  const { pending, signed, missed } = sortReviews(self, closed)
  const [first, ...more] = pending
  if (!first && signed.length + missed.length + closed.length === 0 && !history)
    return <PhoneEmpty icon={TargetIcon} title={text.empty.title} text={text.empty.text} />
  return (
    <>
      {first ? <ToSign review={first} /> : null}
      <SelfGroup
        id="rv-more"
        title={own.more}
        reviews={more}
        detail={({ cycle }) => interpolate(own.due, { date: formatCalendarDate(cycle.signBy) })}
      />
      <SelfGroup id="rv-signed" title={own.signed} reviews={signed} detail={signedText} />
      <SelfGroup id="rv-missed" title={own.missed} reviews={missed} detail={() => own.missedText} />
      {closed.length > 0 ? (
        <PhoneGroup id="rv-closed" title={own.closed} count={closed.length}>
          <ul className="phn-rows">
            {closed.map(({ id, cycle, closedAt }) => (
              <li key={id}>
                <PhoneRow
                  title={cycle.name}
                  detail={
                    closedAt
                      ? interpolate(performanceMessages.review.closedOn, { date: day(closedAt) })
                      : formatRange(cycle.periodStart, cycle.periodEnd)
                  }
                  to={closedRoute(id)}
                />
              </li>
            ))}
          </ul>
        </PhoneGroup>
      ) : null}
      {history ? (
        <div className="rv-history">
          <PhoneRow title={pastMessages.title} detail={own.past} to={areas.mine.path} />
        </div>
      ) : null}
    </>
  )
}

function ListBones() {
  return (
    <div role="status" aria-live="polite" aria-busy="true">
      <span className="e-visually-hidden">{text.loading}</span>
      <div className="phn-bones" aria-hidden="true">
        <div className="phn-lead">
          <Bone width="42%" height={12} />
          <Bone width="68%" height={18} />
          <Bone width="100%" height={46} />
        </div>
        <div className="rv-history">
          {['58%', '46%'].map((width) => (
            <div key={width} className="phn-row">
              <span className="phn-row-text">
                <Bone width={width} height={15} />
                <Bone width="34%" height={11} />
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

export function PhoneReviewsPage() {
  const resource = useResource(loadEverything, { live: true })
  const past = useOverview('mine')
  return (
    <>
      <PageHeader title={text.title} />
      {resource.status === 'loading' ? <ListBones /> : null}
      {resource.status === 'error' ? (
        <PhoneTrouble {...performanceMessages.failure} onRetry={() => resource.retry?.()} />
      ) : null}
      {resource.status === 'ready' ? (
        <ReviewsView {...resource.data} history={past.status === 'ready' && !isEmpty(past.data)} />
      ) : null}
    </>
  )
}

export function MissingReview() {
  return (
    <PhoneEmpty
      icon={TargetIcon}
      title={own.missing.title}
      text={own.missing.text}
      action={<ButtonLink to={myReviewsRoute}>{own.missing.back}</ButtonLink>}
    />
  )
}

export function ClosedReview({ review, self }: { review: MyReview; self: SelfReview | undefined }) {
  const { cycle, closedAt, criteria, strongest, toDevelop } = review
  const signed = self?.status === 'signed' ? self : undefined
  const said = signed?.content
  return (
    <article>
      <p className="phn-summary">
        {[
          formatRange(cycle.periodStart, cycle.periodEnd),
          closedAt ? interpolate(performanceMessages.review.closedOn, { date: day(closedAt) }) : null,
        ]
          .filter(Boolean)
          .map((line) => `${line}.`)
          .join(' ')}
      </p>
      <ReadCriteria
        criteria={criteria.map((criterion) => ({
          ...criterion,
          notes: said
            ? [
                interpolate(own.selfLevel, {
                  level: levelName(criterionValue(said, criterion.key).level).toLowerCase(),
                }),
              ]
            : undefined,
        }))}
      />
      <ReadClosing strongest={strongest} toDevelop={toDevelop} />
      {signed ? (
        <div className="rv-history">
          <PhoneRow
            title={own.seeSelf}
            detail={signed.signedAt ? interpolate(own.signedOn, { date: day(signed.signedAt) }) : null}
            to={selfRoute(signed.id)}
          />
        </div>
      ) : null}
    </article>
  )
}

export function PhoneClosedReviewPage() {
  const { reviewId = '' } = useParams()
  const resource = useResource(loadEverything)
  const data = resource.status === 'ready' ? resource.data : null
  const review = data?.closed.find(({ id }) => id === reviewId)
  return (
    <>
      <PageHeader title={review?.cycle.name ?? text.title} />
      {resource.status === 'loading' ? <ReadBones label={performanceMessages.review.loading} /> : null}
      {resource.status === 'error' ? (
        <PhoneTrouble {...performanceMessages.failure} onRetry={() => resource.retry?.()} />
      ) : null}
      {data && !review ? <MissingReview /> : null}
      {review ? (
        <ClosedReview review={review} self={data?.self.find(({ cycle }) => cycle.id === review.cycle.id)} />
      ) : null}
    </>
  )
}
