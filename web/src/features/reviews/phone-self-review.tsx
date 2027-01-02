import { type FormEvent, type ReactNode, useCallback, useEffect, useState } from 'react'
import { useParams, useSearchParams } from 'react-router'
import { type Level, levels, type ReviewContent } from '../../../../src/reviews/performance/model.js'
import { useResource } from '../../api/use-resource.js'
import { formatCalendarDate, interpolate, plural } from '../../i18n/format.js'
import { haptic } from '../../phone/app-bridge.js'
import { ByAi } from '../../phone/by-ai.js'
import { usePhoneNotice } from '../../phone/frame.js'
import { useGoBack } from '../../phone/go-back.js'
import { GrowingField } from '../../phone/growing-field.js'
import { PhoneGroup, PhoneRow } from '../../phone/rows.js'
import { PhoneTrouble } from '../../phone/trouble.js'
import { PageHeader } from '../../shell/page-header.js'
import { Button } from '../../ui/button.js'
import { InfoIcon } from '../../ui/icons.js'
import { RadioGroup } from '../../ui/radio-group.js'
import { StatusDot } from '../../ui/status-dot.js'
import { loadSelfReviews, type SelfReview, saveSelfReview, signSelfReview } from './performance-api.js'
import { performanceMessages } from './performance-messages.js'
import {
  type DraftField,
  draftWithoutEvidence,
  examplesAsked,
  missingLevels,
  startingContent,
  useDraftFields,
} from './performance-review.js'
import { sameAsDraft, selfError } from './performance-self.js'
import { EvidenceRows, ReadBones, ReadClosing, ReadCriteria } from './phone-read-review.js'
import { MissingReview, signedText } from './phone-reviews.js'
import { myReviewsRoute, partParam, selfRoute } from './review-routes.js'
import {
  type Closing,
  closingPart,
  closings,
  criterionValue,
  evidenceOf,
  leftToPerson,
  partOf,
  withCriterion,
} from './self-review-draft.js'
import { SignSheet } from './sign-sheet.js'
import { useKeptDraft } from './use-kept-draft.js'

const own = performanceMessages.phone
const text = performanceMessages.self
const reviewText = performanceMessages.review
const levelText = performanceMessages.level
const longest = { criterion: 1000, closing: 600 }

function introOf({ suggestion, cycle }: SelfReview): string {
  const date = formatCalendarDate(cycle.signBy)
  if (suggestion === null) return interpolate(own.introNoDraft, { date })
  return interpolate(draftWithoutEvidence(suggestion) ? own.introNoEvidence : own.intro, { date })
}

function CriterionRows({ review, content }: { review: SelfReview; content: ReviewContent }) {
  const { suggestion } = review
  const bare = draftWithoutEvidence(suggestion)
  return (
    <ul className="phn-rows rv-rows">
      {review.cycle.model.criteria.map(({ key, name }) => {
        const value = criterionValue(content, key)
        const said = value.text || (!bare && leftToPerson(suggestion, key, value) ? own.noRecord : '')
        return (
          <li key={key}>
            <PhoneRow
              whole
              title={name}
              detail={said ? <span className="rv-excerpt">{said}</span> : null}
              aside={
                <span className="rv-level">
                  {value.level ? (
                    levelText[value.level]
                  ) : (
                    <>
                      <StatusDot status="warn" />
                      {own.missingLevel}
                    </>
                  )}
                </span>
              }
              to={selfRoute(review.id, key)}
            />
          </li>
        )
      })}
    </ul>
  )
}

export function SelfOverview({
  review,
  content,
  unsaved,
  onSign,
}: {
  review: SelfReview
  content: ReviewContent
  unsaved: boolean
  onSign: () => Promise<void>
}) {
  const [asking, setAsking] = useState(false)
  const total = content.criteria.length
  const missing = missingLevels(content)
  const untouched = review.suggestion !== null && sameAsDraft(content, review.suggestion)
  return (
    <div className="phn-page">
      <header className="rv-head">
        <h2>{review.cycle.name}</h2>
        <p>{introOf(review)}</p>
      </header>
      <PhoneGroup
        id="rv-criteria"
        title={reviewText.criteria}
        aside={
          <span className="phn-group-count">
            {interpolate(own.leveled, { count: total - missing, total })}
          </span>
        }
      >
        <CriterionRows review={review} content={content} />
      </PhoneGroup>
      <PhoneGroup id="rv-closing" title={own.closing}>
        <ul className="phn-rows">
          {closings.map((closing) => (
            <li key={closing}>
              <PhoneRow
                whole
                title={reviewText[closing]}
                detail={<span className="rv-excerpt">{content[closing] || reviewText.noText}</span>}
                to={selfRoute(review.id, closingPart(closing))}
              />
            </li>
          ))}
        </ul>
      </PhoneGroup>
      <div className="phn-send rv-foot">
        <p role="status">
          {unsaved ? own.unsaved : missing > 0 ? plural(missing, reviewText.missingLevels) : own.signHint}
        </p>
        <Button
          variant="primary"
          disabled={missing > 0}
          onClick={() => {
            haptic('tap')
            setAsking(true)
          }}
        >
          {own.sign}
        </Button>
      </div>
      <SignSheet
        open={asking}
        title={untouched ? text.untouched : own.signTitle}
        text={untouched ? text.untouchedText : own.signText}
        action={untouched ? text.signAnyway : own.sign}
        describe={selfError}
        onClose={() => setAsking(false)}
        onSign={onSign}
      />
    </div>
  )
}

function PartForm({
  title,
  detail,
  ready,
  onDone,
  children,
}: {
  title: string
  detail?: string
  ready: boolean
  onDone: () => void
  children: ReactNode
}) {
  return (
    <form
      className="phn-form rv-part"
      noValidate
      onSubmit={(event: FormEvent) => {
        event.preventDefault()
        if (!ready) return
        haptic('tap')
        onDone()
      }}
    >
      <header className="rv-head">
        <h2>{title}</h2>
        {detail ? <p>{detail}</p> : null}
      </header>
      {children}
      <div className="phn-send">
        <Button type="submit" variant="primary" disabled={!ready}>
          {own.done}
        </Button>
      </div>
    </form>
  )
}

type AiField = (field: DraftField) => boolean | null

export function CriterionPart({
  review,
  content,
  criterionKey,
  aiField,
  onLevel,
  onText,
  onDone,
}: {
  review: SelfReview
  content: ReviewContent
  criterionKey: string
  aiField: AiField
  onLevel: (level: Level) => void
  onText: (text: string) => void
  onDone: () => void
}) {
  const criterion = review.cycle.model.criteria.find(({ key }) => key === criterionKey)
  if (!criterion) return null
  const { key, name, detail } = criterion
  const value = criterionValue(content, key)
  const evidence = evidenceOf(review.suggestion, key)
  return (
    <PartForm title={name} detail={detail} ready={value.level !== null} onDone={onDone}>
      <div className="e-field">
        <RadioGroup
          label={interpolate(reviewText.level, { criterion: name })}
          hideLabel
          look="plain"
          className="phn-seg is-wide"
          options={levels.map((level) => ({ value: level, label: levelText[level] }))}
          value={value.level}
          onChange={(level) => {
            haptic('pick')
            onLevel(level)
          }}
        />
        {aiField(`${key}:level`) ? <ByAi>{reviewText.aiChose}</ByAi> : null}
      </div>
      <GrowingField
        label={interpolate(text.text, { criterion: name.toLowerCase() })}
        value={value.text}
        max={longest.criterion}
        placeholder={own.placeholder}
        note={aiField(`${key}:text`) ? <ByAi>{reviewText.aiWrote}</ByAi> : null}
        onChange={onText}
      />
      {examplesAsked(review.suggestion, key) ? (
        <p className="rv-note">
          <InfoIcon weight="bold" aria-hidden="true" />
          {own.noRecordNote}
        </p>
      ) : null}
      {evidence.length > 0 ? (
        <div className="rv-from">
          <PhoneGroup id="rv-from" title={own.source} count={evidence.length}>
            <EvidenceRows items={evidence} />
          </PhoneGroup>
        </div>
      ) : null}
    </PartForm>
  )
}

export function ClosingPart({
  closing,
  content,
  aiField,
  onText,
  onDone,
}: {
  closing: Closing
  content: ReviewContent
  aiField: AiField
  onText: (text: string) => void
  onDone: () => void
}) {
  return (
    <PartForm title={reviewText[closing]} ready onDone={onDone}>
      <GrowingField
        label={reviewText[closing]}
        hideLabel
        value={content[closing]}
        max={longest.closing}
        note={aiField(closing) ? <ByAi>{reviewText.aiWrote}</ByAi> : null}
        onChange={onText}
      />
    </PartForm>
  )
}

export function SelfReviewForm({ review, onStale }: { review: SelfReview; onStale: () => void }) {
  const { model } = review.cycle
  const notify = usePhoneNotice()
  const toList = useGoBack(myReviewsRoute)
  const toOverview = useGoBack(selfRoute(review.id))
  const [params] = useSearchParams()
  const { content, change, unsaved, keep, sign } = useKeptDraft(review, {
    save: saveSelfReview,
    describe: selfError,
    changed: own.changed,
    onStale,
  })
  const { touch, aiField } = useDraftFields(review.suggestion, content)
  const part = partOf(model, params.get(partParam))
  const open = part !== null
  useEffect(() => {
    if (!open) void keep()
  }, [open, keep])
  const onSign = async () => {
    if (!(await sign(signSelfReview))) return
    haptic('done')
    notify({ tone: 'ok', text: own.signedNotice })
    toList()
  }
  if (part?.kind === 'criterion') {
    const { key } = part.criterion
    return (
      <>
        <PageHeader title={interpolate(own.step, { at: part.at, total: model.criteria.length })} />
        <CriterionPart
          key={key}
          review={review}
          content={content}
          criterionKey={key}
          aiField={aiField}
          onLevel={(level) => {
            touch(`${key}:level`)
            change(withCriterion(content, key, { level }))
          }}
          onText={(next) => {
            touch(`${key}:text`)
            change(withCriterion(content, key, { text: next }))
          }}
          onDone={toOverview}
        />
      </>
    )
  }
  if (part?.kind === 'closing') {
    const { closing } = part
    return (
      <>
        <PageHeader title={own.closing} />
        <ClosingPart
          key={closing}
          closing={closing}
          content={content}
          aiField={aiField}
          onText={(next) => {
            touch(closing)
            change({ ...content, [closing]: next })
          }}
          onDone={toOverview}
        />
      </>
    )
  }
  return (
    <>
      <PageHeader title={text.title} />
      <SelfOverview review={review} content={content} unsaved={unsaved} onSign={onSign} />
    </>
  )
}

export function ReadSelfReview({ review }: { review: SelfReview }) {
  const { model } = review.cycle
  const content = startingContent(model, review)
  return (
    <article>
      <header className="rv-head">
        <h2>{review.cycle.name}</h2>
        <p>{review.status === 'signed' ? signedText(review) : own.missedText}</p>
      </header>
      <ReadCriteria
        criteria={model.criteria.map(({ key, name }) => ({
          key,
          name,
          ...criterionValue(content, key),
          evidence: evidenceOf(review.suggestion, key),
        }))}
      />
      <ReadClosing strongest={content.strongest} toDevelop={content.toDevelop} />
    </article>
  )
}

function SelfReviewScreen({ reviewId, onStale }: { reviewId: string; onStale: () => void }) {
  const resource = useResource(loadSelfReviews)
  const review = resource.status === 'ready' ? resource.data.find(({ id }) => id === reviewId) : undefined
  if (review?.canEdit) return <SelfReviewForm review={review} onStale={onStale} />
  return (
    <>
      <PageHeader title={text.title} />
      {resource.status === 'loading' ? <ReadBones label={performanceMessages.mine.loading} /> : null}
      {resource.status === 'error' ? (
        <PhoneTrouble {...performanceMessages.failure} onRetry={() => resource.retry?.()} />
      ) : null}
      {resource.status === 'ready' && !review ? <MissingReview /> : null}
      {review ? <ReadSelfReview review={review} /> : null}
    </>
  )
}

export function PhoneSelfReviewPage() {
  const { reviewId = '' } = useParams()
  const [round, setRound] = useState(0)
  const reload = useCallback(() => setRound((current) => current + 1), [])
  return <SelfReviewScreen key={round} reviewId={reviewId} onStale={reload} />
}
