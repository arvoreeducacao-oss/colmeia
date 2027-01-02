import { type ReactNode, useCallback, useEffect, useState } from 'react'
import {
  type Level,
  levels,
  type ReviewContent,
  type ReviewModel,
} from '../../../../src/reviews/performance/model.js'
import { ApiError } from '../../api/fetch-json.js'
import type { Resource } from '../../api/use-resource.js'
import { formatCalendarDate, interpolate, plural } from '../../i18n/format.js'
import { haptic } from '../../phone/app-bridge.js'
import { useBarTitle } from '../../phone/bar-title.js'
import { ByAi } from '../../phone/by-ai.js'
import { PhoneEmpty } from '../../phone/empty.js'
import { usePhoneNotice } from '../../phone/frame.js'
import { useGoBack } from '../../phone/go-back.js'
import { GrowingField } from '../../phone/growing-field.js'
import { HelpSheet } from '../../phone/help-sheet.js'
import { PhoneLoading } from '../../phone/loading.js'
import { PhoneGroup, PhoneRow } from '../../phone/rows.js'
import { PhoneTrouble } from '../../phone/trouble.js'
import { useSession } from '../../session/session-context.js'
import { AiMark } from '../../ui/ai.js'
import { Avatar } from '../../ui/avatar.js'
import { Bone } from '../../ui/bone.js'
import { Button, ButtonLink } from '../../ui/button.js'
import { InfoIcon, TargetIcon } from '../../ui/icons.js'
import { RadioGroup } from '../../ui/radio-group.js'
import { StatusDot } from '../../ui/status-dot.js'
import { localToday, tenure } from '../people/format.js'
import { useReloadable } from '../time/use-reloadable.js'
import { loadReview, type Review, saveReview, signReview } from './performance-api.js'
import { rowDot } from './performance-cycle-page.js'
import { performanceMessages } from './performance-messages.js'
import { cellLabel } from './performance-parts.js'
import {
  criterionAnchor,
  type DraftField,
  draftWithoutEvidence,
  examplesAsked,
  firstMissingLevel,
  firstNameOf,
  LevelMissing,
  missingLevels,
  requestError,
  showMissingLevel,
  startingContent,
  useDraftFields,
} from './performance-review.js'
import { EvidenceSheet, levelName, ReadClosing, ReadCriteria } from './phone-read-review.js'
import { teamCycleRoute } from './review-routes.js'
import { type Closing, closings, criterionValue, evidenceOf, withCriterion } from './self-review-draft.js'
import { SignSheet } from './sign-sheet.js'
import { useKeptDraft } from './use-kept-draft.js'

const text = performanceMessages.review
const own = performanceMessages.phone
const team = own.team
const longest = { criterion: 1000, closing: 600 }

const day = (moment: string) => formatCalendarDate(moment.slice(0, 10))
const lowerLevel = (level: Level | null) => levelName(level).toLowerCase()

export const callName = ({ person }: Pick<Review, 'person'>) =>
  person ? (person.preferredName ?? firstNameOf(person.name)) : ''

function Hero({ review: { person }, today }: { review: Review; today: string }) {
  if (!person) return null
  const meta = [
    [person.positionTitle, person.teamName].filter(Boolean).join(' em '),
    person.startDate ? interpolate(text.tenure, { tenure: tenure(person.startDate, today) }) : null,
  ]
    .filter(Boolean)
    .join(', ')
  return (
    <header className="mbr-hero rv-person">
      <Avatar name={person.name} personId={person.id} size="lg" />
      <div>
        <h2>{person.name}</h2>
        {meta ? <p>{meta}</p> : null}
      </div>
    </header>
  )
}

const suggestedLevel = ({ suggestion }: Review, key: string) =>
  suggestion?.criteria.find((criterion) => criterion.key === key)?.level ?? null

const selfLevel = ({ selfReview }: Review, key: string) =>
  selfReview
    ? interpolate(text.selfSaid, { level: lowerLevel(criterionValue(selfReview.content, key).level) })
    : undefined

function Wrote({ review, said }: { review: Review; said: string | undefined }) {
  if (!said) return null
  return (
    <div className="rv-wrote">
      <p>{interpolate(team.wrote, { name: callName(review) })}</p>
      <p className="rv-said e-copyable">{said}</p>
    </div>
  )
}

function Opening({ review }: { review: Review }) {
  const { suggestion, selfStatus, selfReview } = review
  const bare = draftWithoutEvidence(suggestion)
  const self =
    selfStatus === 'drafting' || selfStatus === 'to_sign'
      ? text.selfPending[selfStatus]
      : selfReview?.signedAt
        ? interpolate(team.selfSigned, { date: day(selfReview.signedAt) })
        : null
  return (
    <div className="rv-opening">
      {suggestion && !bare ? <ByAi>{performanceMessages.self.tag}</ByAi> : null}
      {suggestion ? null : <p>{text.noDraft}</p>}
      {bare ? <Note>{text.noEvidence}</Note> : null}
      {self ? <p>{self}</p> : null}
    </div>
  )
}

function Note({ children }: { children: ReactNode }) {
  return (
    <p className="rv-note">
      <InfoIcon weight="bold" aria-hidden="true" />
      {children}
    </p>
  )
}

type AiField = (field: DraftField) => boolean | null

function CriterionFields({
  review,
  criterion: { key, name, detail, axis },
  content,
  flagged,
  aiField,
  onLevel,
  onText,
}: {
  review: Review
  criterion: ReviewModel['criteria'][number]
  content: ReviewContent
  flagged: boolean
  aiField: AiField
  onLevel: (level: Level) => void
  onText: (text: string) => void
}) {
  const { suggestion, selfReview } = review
  const value = criterionValue(content, key)
  const suggested = suggestedLevel(review, key)
  const self = selfLevel(review, key)
  const evidence = evidenceOf(suggestion, key)
  return (
    <li>
      <div className="rv-criterion-head">
        <h3>{name}</h3>
        <HelpSheet label={name} text={detail} />
        <span>{performanceMessages.axis[axis]}</span>
      </div>
      <div className="e-field" id={criterionAnchor(review.id, key)}>
        <RadioGroup
          label={interpolate(text.level, { criterion: name })}
          hideLabel
          look="plain"
          className="phn-seg is-wide"
          options={levels.map((level) => ({ value: level, label: levelName(level) }))}
          value={value.level}
          onChange={(level) => {
            haptic('pick')
            onLevel(level)
          }}
        />
        {flagged && !value.level ? <LevelMissing /> : null}
        {suggested || self ? (
          <p className="rv-compare">
            {suggested ? (
              <span>{interpolate(text.aiSuggested, { level: lowerLevel(suggested) })}</span>
            ) : null}
            {self ? <span>{self}</span> : null}
          </p>
        ) : null}
      </div>
      <GrowingField
        label={interpolate(text.text, { criterion: name })}
        hideLabel
        value={value.text}
        max={longest.criterion}
        rows={2}
        placeholder={interpolate(text.placeholder, {
          name: callName(review),
          criterion: name.toLowerCase(),
        })}
        note={aiField(`${key}:text`) ? <ByAi>{text.aiWrote}</ByAi> : null}
        aside={
          <EvidenceSheet criterion={name} items={evidence} count={text.evidence} title={text.evidenceTitle} />
        }
        onChange={onText}
      />
      {!draftWithoutEvidence(suggestion) && examplesAsked(suggestion, key) ? (
        <Note>{text.askExamples}</Note>
      ) : null}
      <Wrote review={review} said={selfReview ? criterionValue(selfReview.content, key).text : undefined} />
    </li>
  )
}

function ClosingField({
  review,
  closing,
  content,
  aiField,
  onText,
}: {
  review: Review
  closing: Closing
  content: ReviewContent
  aiField: AiField
  onText: (text: string) => void
}) {
  return (
    <li>
      <GrowingField
        label={text[closing]}
        value={content[closing]}
        max={longest.closing}
        rows={2}
        note={aiField(closing) ? <ByAi>{text.aiWrote}</ByAi> : null}
        onChange={onText}
      />
      <Wrote review={review} said={review.selfReview?.content[closing]} />
    </li>
  )
}

export function TeamReviewForm({
  review,
  today = localToday(),
  onSigned,
  onStale,
}: {
  review: Review
  today?: string
  onSigned: (review: Review) => void
  onStale: () => void
}) {
  const { criteria } = review.cycle.model
  const name = callName(review)
  const notify = usePhoneNotice()
  const toCycle = useGoBack(teamCycleRoute(review.cycle.id))
  const { content, change, unsaved, keep, sign } = useKeptDraft(review, {
    save: saveReview,
    describe: requestError,
    changed: team.changed,
    onStale,
  })
  const { touch, aiField } = useDraftFields(review.suggestion, content)
  const [flagged, setFlagged] = useState<string | null>(null)
  const [asking, setAsking] = useState(false)
  const missing = missingLevels(content)
  const keepQuietly = () => void keep(unsaved)
  const ask = () => {
    const key = firstMissingLevel(
      criteria.map((criterion) => criterion.key),
      content,
    )
    if (key === null) {
      haptic('tap')
      return setAsking(true)
    }
    haptic('wrong')
    setFlagged(key)
    showMissingLevel(review.id, key)
  }
  return (
    <form
      className="phn-form rv-team"
      noValidate
      onBlur={keepQuietly}
      onSubmit={(event) => {
        event.preventDefault()
        ask()
      }}
    >
      <Hero review={review} today={today} />
      <Opening review={review} />
      <ol className="rv-fields" aria-label={text.criteria}>
        {criteria.map((criterion) => (
          <CriterionFields
            key={criterion.key}
            review={review}
            criterion={criterion}
            content={content}
            flagged={flagged === criterion.key}
            aiField={aiField}
            onLevel={(level) => {
              touch(`${criterion.key}:level`)
              change(withCriterion(content, criterion.key, { level }))
              keepQuietly()
            }}
            onText={(next) => {
              touch(`${criterion.key}:text`)
              change(withCriterion(content, criterion.key, { text: next }))
            }}
          />
        ))}
      </ol>
      <ul className="rv-fields" aria-label={own.closing}>
        {closings.map((closing) => (
          <ClosingField
            key={closing}
            review={review}
            closing={closing}
            content={content}
            aiField={aiField}
            onText={(next) => {
              touch(closing)
              change({ ...content, [closing]: next })
            }}
          />
        ))}
      </ul>
      <div className="rv-foot rv-sign">
        <p role="status">
          {unsaved ? own.unsaved : missing > 0 ? plural(missing, text.missingLevels) : text.signHint}
        </p>
        <Button type="submit" variant="primary">
          {text.sign}
        </Button>
      </div>
      <SignSheet
        open={asking}
        title={interpolate(text.signConfirm, { name })}
        text={text.signConfirmText}
        action={text.signAnyway}
        describe={requestError}
        onClose={() => setAsking(false)}
        onSign={async () => {
          const signed = await sign(signReview)
          if (!signed) return
          haptic('done')
          notify({ tone: 'ok', text: interpolate(team.signed, { name }) })
          onSigned(signed)
          toCycle()
        }}
      />
    </form>
  )
}

function Placement({ placement: { proposed, calibrated } }: Pick<Review, 'placement'>) {
  const box = performanceMessages.nineBox
  const final = calibrated ?? proposed
  if (!final) return null
  const moved = calibrated && proposed && cellLabel(calibrated) !== cellLabel(proposed)
  return (
    <PhoneGroup id="rv-placement" title={box.title} aside={<HelpSheet label={box.title} text={box.help} />}>
      <PhoneRow
        whole
        title={cellLabel(final)}
        detail={
          moved
            ? interpolate(box.moved, { cell: cellLabel(proposed) })
            : calibrated
              ? box.calibrated
              : box.proposed
        }
      />
    </PhoneGroup>
  )
}

function trailOf({ signedBy, signedAt, calibratedBy, calibratedAt, closedAt }: Review): string[] {
  return [
    signedBy && signedAt ? interpolate(text.signedBy, { name: signedBy.name, date: day(signedAt) }) : null,
    calibratedBy && calibratedAt
      ? interpolate(text.calibratedBy, { name: calibratedBy.name, date: day(calibratedAt) })
      : null,
    closedAt ? interpolate(text.closedOn, { date: day(closedAt) }) : null,
  ].filter((line) => line !== null)
}

export function ReadTeamReview({ review, today = localToday() }: { review: Review; today?: string }) {
  const { model } = review.cycle
  const { status, selfReview, selfStatus, suggestion } = review
  const content = startingContent(model, review)
  const trail = trailOf(review)
  return (
    <article>
      <Hero review={review} today={today} />
      <div className="rv-opening rv-trail">
        <p>
          <StatusDot status={rowDot[status]} />
          {performanceMessages.reviewStatus[status]}
        </p>
        {trail.map((line) => (
          <p key={line}>{`${line}.`}</p>
        ))}
        {selfStatus === 'drafting' || selfStatus === 'to_sign' ? <p>{text.selfPending[selfStatus]}</p> : null}
      </div>
      <ReadCriteria
        criteria={model.criteria.map(({ key, name }) => {
          const value = criterionValue(content, key)
          const suggested = suggestedLevel(review, key)
          const notes = [
            suggested && suggested !== value.level
              ? interpolate(text.aiSuggested, { level: lowerLevel(suggested) })
              : null,
            selfLevel(review, key),
          ].filter((note) => typeof note === 'string')
          return {
            key,
            name,
            ...value,
            evidence: evidenceOf(suggestion, key),
            notes,
            more: (
              <Wrote
                review={review}
                said={selfReview ? criterionValue(selfReview.content, key).text : undefined}
              />
            ),
          }
        })}
      />
      <ReadClosing strongest={content.strongest} toDevelop={content.toDevelop} />
      {selfReview ? (
        <PhoneGroup id="rv-self" title={interpolate(text.selfTitle, { name: callName(review) })}>
          {selfReview.signedAt ? (
            <p className="rv-self-signed">
              {interpolate(text.selfSignedOn, { date: day(selfReview.signedAt) })}
            </p>
          ) : null}
          <ReadClosing {...selfReview.content} />
        </PhoneGroup>
      ) : null}
      <Placement placement={review.placement} />
    </article>
  )
}

export function TeamReview({
  review,
  today = localToday(),
  onSigned,
  onStale,
}: {
  review: Review
  today?: string
  onSigned: (review: Review) => void
  onStale: () => void
}) {
  if (review.status === 'excluded' || review.status === 'drafting')
    return (
      <>
        <Hero review={review} today={today} />
        <p className="rv-writing" role="status">
          {review.status === 'drafting' ? <AiMark state="working" /> : null}
          {review.status === 'drafting'
            ? text.drafting
            : interpolate(text.excluded, {
                reason: review.excludedReason
                  ? performanceMessages.excludedReason[review.excludedReason].toLowerCase()
                  : '',
              })}
        </p>
      </>
    )
  if (review.canEdit)
    return <TeamReviewForm review={review} today={today} onSigned={onSigned} onStale={onStale} />
  return <ReadTeamReview review={review} today={today} />
}

function ReviewBones() {
  return (
    <PhoneLoading label={text.loading}>
      <div className="phn-bones" aria-hidden="true">
        <div className="mbr-hero">
          <Bone className="mbr-bone-photo" />
          <div>
            <Bone width="148px" height={18} />
            <Bone width="196px" height={12} />
          </div>
        </div>
        <div className="rv-criteria">
          {['38%', '44%', '48%'].map((width) => (
            <div key={width} className="rv-bone">
              <Bone width={width} height={18} />
              <Bone width="100%" height={44} />
              <Bone width="100%" height={92} />
            </div>
          ))}
        </div>
      </div>
    </PhoneLoading>
  )
}

export function MissingTeamReview({ cycleId }: { cycleId: string }) {
  const { title, text: why, back } = team.missing
  return (
    <PhoneEmpty
      icon={TargetIcon}
      title={title}
      text={why}
      action={<ButtonLink to={teamCycleRoute(cycleId)}>{back}</ButtonLink>}
    />
  )
}

const outOfReach = (resource: Resource<unknown>) =>
  resource.status === 'error' &&
  resource.error instanceof ApiError &&
  (resource.error.status === 403 || resource.error.status === 404)

type TeamReviewProps = {
  cycleId: string
  reviewId: string
  waiting: boolean
  onSigned: (review: Review) => void
}

function LoadedReview({
  cycleId,
  reviewId,
  waiting,
  onSigned,
  onStale,
}: TeamReviewProps & { onStale: () => void }) {
  const session = useSession()
  const [drafting, setDrafting] = useState(false)
  const { resource } = useReloadable(() => loadReview(reviewId, session), drafting ? 10_000 : undefined)
  const review = resource.status === 'ready' && !waiting ? resource.data : null
  const status = review?.status
  useEffect(() => setDrafting(status === 'drafting'), [status])
  useBarTitle(review?.person ? interpolate(team.of, { name: callName(review) }) : team.one)
  if (review) return <TeamReview review={review} onSigned={onSigned} onStale={onStale} />
  if (resource.status !== 'error') return <ReviewBones />
  return outOfReach(resource) ? (
    <MissingTeamReview cycleId={cycleId} />
  ) : (
    <PhoneTrouble {...performanceMessages.failure} onRetry={() => resource.retry?.()} />
  )
}

export function PhoneTeamReview(props: TeamReviewProps) {
  const [round, setRound] = useState(0)
  const reload = useCallback(() => setRound((current) => current + 1), [])
  return <LoadedReview key={round} {...props} onStale={reload} />
}
