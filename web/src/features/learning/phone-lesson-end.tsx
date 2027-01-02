import { Check } from '@phosphor-icons/react'
import { useEffect, useRef, useState } from 'react'
import { useLocation } from 'react-router'
import { interpolate, plural } from '../../i18n/format.js'
import { haptic } from '../../phone/app-bridge.js'
import { Bone } from '../../ui/bone.js'
import { Button, ButtonLink } from '../../ui/button.js'
import { Dialog } from '../../ui/dialog.js'
import { HeartBreakIcon, TrophyIcon } from '../../ui/icons.js'
import type { LessonDone, LessonView, Question } from './api.js'
import { myCertificateRoute } from './certificate-page.js'
import { endText, toneOf } from './feedback.js'
import { useBackToTrack } from './lesson-exit.js'
import type { LessonFlow } from './lesson-flow.js'
import { messages } from './messages.js'
import { lessonRoute } from './my-tracks-page.js'
import { phoneTracksMessages } from './phone-tracks-messages.js'
import { Pin } from './rich-text.js'
import { surveyMessages } from './survey-messages.js'

const t = phoneTracksMessages.done

export function Clues({ question }: { question: Question }) {
  if (!question.clues || question.clues.length === 0) return null
  return (
    <ol className="tk-clues">
      {question.clues.map((clue) => (
        <li key={clue.n}>
          <Pin n={clue.n} tone={toneOf(question, clue.n)} />
          <span>{clue.text}</span>
        </li>
      ))}
    </ol>
  )
}

function endTitle({ lesson }: LessonView): string {
  if (lesson.survey) return surveyMessages.lesson.done
  return lesson.kind === 'trophy' ? messages.lesson.done.trophyTitle : messages.lesson.done.title
}

function endNote(view: LessonView, done: LessonDone): string | null {
  if (!done.trackCompleted) return endText(done.track, view.lesson.id)
  const closed = interpolate(messages.lesson.done.trackDone, { title: view.track.title })
  return done.points ? `${closed} ${messages.lesson.done.surprise}` : closed
}

function Results({ view, done, flow }: { view: LessonView; done: LessonDone; flow: LessonFlow }) {
  const cells = [
    done.points
      ? {
          key: 'points',
          value: interpolate(messages.lesson.done.pointsGained, { points: done.points.gained }),
          label: plural(done.points.gained, t.points),
        }
      : null,
    view.lesson.questions.length > 0
      ? {
          key: 'first-try',
          value: interpolate(t.amount, { done: flow.firstTry.length, total: flow.total }),
          label: t.firstTryLabel,
        }
      : null,
    { key: 'streak', value: plural(done.streakDays, messages.mine.days), label: t.streakLabel },
    {
      key: 'track',
      value: interpolate(t.amount, { done: done.track.done, total: done.track.total }),
      label: t.trackLabel,
    },
  ].filter((cell) => cell !== null)
  return (
    <ul className="tk-numbers tk-results">
      {cells.map(({ key, value, label }) => (
        <li key={key}>
          <b>{value}</b> <span>{label}</span>
        </li>
      ))}
    </ul>
  )
}

function Review({ questions }: { questions: readonly Question[] }) {
  const [open, setOpen] = useState(false)
  if (questions.length === 0) return null
  return (
    <>
      <Button
        className="tk-review"
        variant="tertiary"
        onClick={() => {
          haptic('tap')
          setOpen(true)
        }}
      >
        {messages.lesson.done.review}
      </Button>
      <Dialog open={open} onClose={() => setOpen(false)} title={messages.lesson.done.review}>
        {questions.map((question) => (
          <section key={question.id} className="tk-review-item">
            <h3>{question.prompt}</h3>
            <Clues question={question} />
          </section>
        ))}
      </Dialog>
    </>
  )
}

export function PhoneLessonDone({
  view,
  done,
  flow,
}: {
  view: LessonView
  done: LessonDone
  flow: LessonFlow
}) {
  const { state } = useLocation()
  const back = useBackToTrack(view.track.id)
  const trophy = view.lesson.kind === 'trophy' || done.trackCompleted
  const Icon = trophy ? TrophyIcon : Check
  const note = endNote(view, done)
  const reviewed = view.lesson.questions
    .map((question) => flow.revealed[question.id])
    .filter((question): question is Question => (question?.clues?.length ?? 0) > 0)
  return (
    <div className="tk-lesson">
      <div className="tk-end">
        <span className="tk-end-mark">
          <Icon weight={trophy ? 'fill' : 'bold'} aria-hidden="true" />
        </span>
        <h2 className="tk-end-title phn-own-title">{endTitle(view)}</h2>
        {note ? <p>{note}</p> : null}
      </div>
      <Results view={view} done={done} flow={flow} />
      <Review questions={reviewed} />
      <div className="tk-foot">
        {done.trackCompleted ? (
          <ButtonLink variant="primary" replace to={myCertificateRoute(view.track.id)}>
            {messages.certificate.open}
          </ButtonLink>
        ) : null}
        {done.next ? (
          <ButtonLink
            variant={done.trackCompleted ? 'default' : 'primary'}
            replace
            state={state}
            to={lessonRoute(done.next.trackId, done.next.lessonId)}
          >
            {messages.lesson.done.next}
          </ButtonLink>
        ) : null}
        <Button onClick={back}>{messages.lesson.done.back}</Button>
      </div>
    </div>
  )
}

export function PhoneOutOfLives({ trackId, onRetry }: { trackId: string; onRetry: () => void }) {
  const back = useBackToTrack(trackId)
  const title = useRef<HTMLHeadingElement>(null)
  useEffect(() => title.current?.focus({ preventScroll: true }), [])
  return (
    <div className="tk-lesson">
      <div className="tk-end">
        <HeartBreakIcon className="tk-end-heart" weight="fill" aria-hidden="true" />
        <h2 className="tk-end-title phn-own-title" ref={title} tabIndex={-1}>
          {messages.lesson.out.title}
        </h2>
        <p>{messages.lesson.out.text}</p>
      </div>
      <div className="tk-foot">
        <Button variant="primary" onClick={onRetry}>
          {messages.lesson.out.retry}
        </Button>
        <Button onClick={back}>{messages.lesson.out.back}</Button>
      </div>
    </div>
  )
}

export function PhoneLessonStop({
  icon: Icon,
  title,
  text,
  trackId,
}: {
  icon: typeof Check
  title: string
  text: string
  trackId: string
}) {
  const back = useBackToTrack(trackId)
  return (
    <section className="phn-trouble">
      <Icon weight="bold" aria-hidden="true" />
      <h2>{title}</h2>
      <p>{text}</p>
      <Button onClick={back}>{messages.lesson.locked.back}</Button>
    </section>
  )
}

export function PhoneLessonSaving() {
  return (
    <div role="status" aria-live="polite" aria-busy="true">
      <span className="e-visually-hidden">{messages.lesson.saving}</span>
      <div className="phn-bones tk-end" aria-hidden="true">
        <Bone className="tk-end-bone" />
        <Bone width="240px" height={30} />
        <Bone width="200px" height={14} />
      </div>
    </div>
  )
}
