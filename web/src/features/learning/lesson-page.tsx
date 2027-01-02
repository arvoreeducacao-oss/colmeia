import { X } from '@phosphor-icons/react'
import { useEffect, useMemo, useRef } from 'react'
import { Link, Navigate, useParams } from 'react-router'
import { ApiError } from '../../api/fetch-json.js'
import { useResource } from '../../api/use-resource.js'
import { interpolate, plural } from '../../i18n/format.js'
import { pageTitle } from '../../shell/page-header.js'
import { Button, ButtonLink } from '../../ui/button.js'
import { DrawnCheck } from '../../ui/drawn-check.js'
import { EmptyState } from '../../ui/empty-state.js'
import {
  CheckCircleIcon,
  DiamondIcon,
  FireIcon,
  HeartBreakIcon,
  HeartIcon,
  LockSimpleIcon,
  ShieldCheckIcon,
  ShieldWarningIcon,
  TargetIcon,
  TrophyIcon,
  XCircleIcon,
} from '../../ui/icons.js'
import { ResourceView } from '../../ui/resource-view.js'
import {
  type Answer,
  type Framing,
  type LessonDone,
  type LessonView,
  loadLesson,
  type Question,
} from './api.js'
import { myCertificateRoute } from './certificate-page.js'
import { endText, feedbackTitle, rightAnswerText, toneOf, wordsFor } from './feedback.js'
import { HintPanel } from './hint-panel.js'
import { answeredCount, firstTryPercent, hasSelection, type LessonFlow, pickByDigit } from './lesson-flow.js'
import { messages } from './messages.js'
import { assistantRoute, lessonRoute, trackRoute } from './my-tracks-page.js'
import { markedText, QuestionView } from './question-view.js'
import { ReadingLesson } from './reading-lesson.js'
import { Pin } from './rich-text.js'
import { SurveyAnswered, SurveyLesson } from './survey-lesson.js'
import { surveyMessages } from './survey-messages.js'
import { type Saving, useLessonRun } from './use-lesson-run.js'
import { VideoLesson } from './video-lesson.js'

function ClueList({ question }: { question: Question }) {
  if (!question.clues || question.clues.length === 0) return null
  return (
    <ol className="lr-clues">
      {question.clues.map((clue) => (
        <li key={clue.n} className="lr-clue">
          <Pin n={clue.n} tone={toneOf(question, clue.n)} />
          <span>{clue.text}</span>
        </li>
      ))}
    </ol>
  )
}

function Feedback({
  question,
  correct,
  framing,
  lives,
}: {
  question: Question
  correct: boolean
  framing: Framing
  lives: number | null
}) {
  const Icon = correct ? CheckCircleIcon : XCircleIcon
  const answer = correct ? null : rightAnswerText(question)
  return (
    <div className={correct ? 'lr-verdict lr-verdict-right' : 'lr-verdict lr-verdict-wrong'}>
      <Icon weight="fill" className="lr-verdict-icon" aria-hidden="true" />
      <div className="lr-verdict-body">
        <p className="lr-verdict-title">{feedbackTitle(question, correct, framing)}</p>
        {answer ? <p className="lr-verdict-answer">{answer}</p> : null}
        <ClueList question={question} />
        {correct ? null : (
          <p className="lr-verdict-text">
            {lives === 0 ? messages.lesson.lastLife : messages.lesson.comesBack}
          </p>
        )}
      </div>
    </div>
  )
}

function JudgeButtons({
  selection,
  framing,
  onSelect,
}: {
  selection: Answer
  framing: Framing
  onSelect: (selection: Answer) => void
}) {
  const words = wordsFor(framing)
  const choices = [
    { verdict: 'safe' as const, label: words.safe, Icon: ShieldCheckIcon },
    { verdict: 'risky' as const, label: words.risky, Icon: ShieldWarningIcon },
  ]
  return (
    <fieldset className="lr-judge">
      <legend className="e-visually-hidden">{words.question}</legend>
      {choices.map(({ verdict, label, Icon }) => {
        const on = selection.verdict === verdict
        return (
          <button
            key={verdict}
            type="button"
            aria-pressed={on}
            className={`lr-judge-button lr-judge-${verdict}${on ? ' lr-judge-on' : ''}`}
            onClick={() => onSelect({ ...selection, verdict })}
          >
            <Icon weight="fill" aria-hidden="true" />
            {label}
          </button>
        )
      })}
    </fieldset>
  )
}

function Finished({ view, done, flow }: { view: LessonView; done: LessonDone; flow: LessonFlow }) {
  const trophy = view.lesson.kind === 'trophy' || done.trackCompleted
  const text = done.trackCompleted
    ? [
        interpolate(messages.lesson.done.trackDone, { title: view.track.title }),
        ...(done.points ? [messages.lesson.done.surprise] : []),
      ].join(' ')
    : endText(done.track, view.lesson.id)
  const reviewed = view.lesson.questions
    .map((question) => flow.revealed[question.id])
    .filter((question): question is Question => question !== undefined && (question.clues?.length ?? 0) > 0)
  const tiles =
    view.lesson.questions.length === 0
      ? 'lr-tiles lr-tiles-one'
      : done.points
        ? 'lr-tiles lr-tiles-three'
        : 'lr-tiles'
  return (
    <div className="lr-finished">
      <span className={trophy ? 'lr-finished-mark lr-finished-trophy' : 'lr-finished-mark'}>
        {trophy ? <TrophyIcon weight="fill" aria-hidden="true" /> : <DrawnCheck />}
      </span>
      <h1 className="lr-finished-title">
        {view.lesson.survey
          ? surveyMessages.lesson.done
          : view.lesson.kind === 'trophy'
            ? messages.lesson.done.trophyTitle
            : messages.lesson.done.title}
      </h1>
      {text ? <p className="lr-finished-text">{text}</p> : null}
      <dl className={tiles}>
        {done.points ? (
          <div className="lr-tile">
            <dt>
              <DiamondIcon weight="fill" aria-hidden="true" />
              {messages.lesson.done.pointsLabel}
            </dt>
            <dd>{interpolate(messages.lesson.done.pointsGained, { points: done.points.gained })}</dd>
          </div>
        ) : null}
        {view.lesson.questions.length === 0 ? null : (
          <div className="lr-tile">
            <dt>
              <TargetIcon aria-hidden="true" />
              {messages.lesson.done.firstTryLabel}
            </dt>
            <dd>{firstTryPercent(flow)}%</dd>
          </div>
        )}
        <div className="lr-tile lr-tile-streak">
          <dt>
            <FireIcon weight="fill" aria-hidden="true" />
            {messages.lesson.done.streakLabel}
          </dt>
          <dd>{plural(done.streakDays, messages.mine.days)}</dd>
        </div>
      </dl>
      <div className="lr-finished-actions">
        {done.trackCompleted ? (
          <ButtonLink variant="primary" size="lg" to={myCertificateRoute(view.track.id)}>
            {messages.certificate.open}
          </ButtonLink>
        ) : null}
        {done.next ? (
          <ButtonLink variant="primary" size="lg" to={lessonRoute(done.next.trackId, done.next.lessonId)}>
            {messages.lesson.done.next}
          </ButtonLink>
        ) : null}
        <ButtonLink size="lg" to={trackRoute(view.track.id)}>
          {messages.lesson.done.back}
        </ButtonLink>
      </div>
      {reviewed.length > 0 ? (
        <details className="lr-review">
          <summary>{messages.lesson.done.review}</summary>
          {reviewed.map((question) => (
            <section key={question.id} className="lr-review-item">
              <h2 className="lr-review-prompt">{question.prompt}</h2>
              <ClueList question={question} />
            </section>
          ))}
        </details>
      ) : null}
    </div>
  )
}

function OutOfLives({ backTo, onRetry }: { backTo: string; onRetry: () => void }) {
  const title = useRef<HTMLHeadingElement>(null)
  useEffect(() => title.current?.focus(), [])
  return (
    <div className="lr-finished">
      <span className="lr-finished-mark lr-finished-out">
        <HeartBreakIcon weight="fill" aria-hidden="true" />
      </span>
      <h1 className="lr-finished-title" ref={title} tabIndex={-1}>
        {messages.lesson.out.title}
      </h1>
      <p className="lr-finished-text">{messages.lesson.out.text}</p>
      <div className="lr-finished-actions">
        <Button variant="primary" size="lg" onClick={onRetry}>
          {messages.lesson.out.retry}
        </Button>
        <ButtonLink size="lg" to={backTo}>
          {messages.lesson.out.back}
        </ButtonLink>
      </div>
    </div>
  )
}

const ownKeys = 'a, summary, input, textarea, .lr-top, .lr-stage button:not([role="radio"])'

export function LessonRunner({
  view,
  initial,
  initialSaving,
}: {
  view: LessonView
  initial?: LessonFlow
  initialSaving?: Saving
}) {
  const run = useLessonRun(view, { initial, initialSaving })
  const { flow, asked, question, checked, correct, out, busy, checkFailed, saving, turn } = run
  const { onSelect, onCheck, onNext } = run
  const stage = useRef<HTMLDivElement>(null)
  const framing = view.unit.framing

  useEffect(() => {
    if (turn > 0) stage.current?.querySelector<HTMLElement>('.lr-prompt')?.focus()
  }, [turn])

  const keys = useRef<(event: KeyboardEvent) => void>(() => {})
  keys.current = (event) => {
    if (event.defaultPrevented || event.repeat || event.metaKey || event.ctrlKey || event.altKey) return
    if (saving.status !== 'idle' || out || !asked) return
    const target = event.target instanceof Element ? event.target : null
    if (event.key === 'Enter') {
      if (target?.closest(ownKeys)) return
      event.preventDefault()
      if (checked) onNext()
      else onCheck()
      return
    }
    if (checked || target?.closest('input, textarea')) return
    const picked = pickByDigit(asked, flow.selection, Number(event.key))
    if (picked) onSelect(picked)
  }

  useEffect(() => {
    const listen = (event: KeyboardEvent) => keys.current(event)
    window.addEventListener('keydown', listen)
    return () => window.removeEventListener('keydown', listen)
  }, [])

  if (saving.status === 'done') return <Finished view={view} done={saving.done} flow={flow} />
  if (saving.status === 'idle' && view.lesson.video) {
    return (
      <VideoLesson
        view={view}
        video={view.lesson.video}
        confirmed={run.confirmed}
        onConfirm={run.onConfirm}
        onFinish={run.onFinish}
      />
    )
  }
  if (saving.status === 'idle' && view.lesson.material) {
    return (
      <ReadingLesson
        view={view}
        url={view.lesson.material.url}
        backTo={trackRoute(view.track.id)}
        onFinish={run.onFinish}
      />
    )
  }
  if (saving.status === 'idle' && view.lesson.survey) {
    const backTo = trackRoute(view.track.id)
    if (view.done) return <SurveyAnswered backTo={backTo} />
    return (
      <SurveyLesson
        view={view}
        questions={view.lesson.survey.questions}
        backTo={backTo}
        initial={run.survey}
        onFinish={run.onFinishSurvey}
      />
    )
  }
  if (saving.status !== 'idle' || !question) {
    return (
      <div className="lr-finished">
        {saving.status === 'failed' ? (
          <>
            <p className="lr-finished-text" role="alert">
              {view.lesson.survey ? surveyMessages.lesson.saveError : messages.lesson.saveError}
            </p>
            <Button variant="primary" onClick={run.onRetrySave}>
              {messages.lesson.retrySave}
            </Button>
          </>
        ) : (
          <p className="e-loading" role="status">
            {messages.lesson.saving}
          </p>
        )}
      </div>
    )
  }

  if (out) return <OutOfLives backTo={trackRoute(view.track.id)} onRetry={run.onRetry} />

  const answered = answeredCount(flow)
  const footLook = checked ? (correct ? 'lr-foot lr-foot-right' : 'lr-foot lr-foot-wrong') : 'lr-foot'
  return (
    <div className="lr-run">
      <div className="lr-top">
        <Link to={trackRoute(view.track.id)} className="lr-close" aria-label={messages.lesson.close}>
          <X aria-hidden="true" />
        </Link>
        <div
          className="lr-progress"
          role="progressbar"
          aria-label={messages.lesson.progressLabel}
          aria-valuemin={0}
          aria-valuemax={flow.total}
          aria-valuenow={answered}
        >
          <i style={{ width: `${flow.total === 0 ? 0 : (100 * answered) / flow.total}%` }} />
        </div>
        <span className="lr-count">
          {interpolate(messages.lesson.progress, { done: answered, total: flow.total })}
        </span>
        {flow.lives === null ? null : (
          <span className="lr-lives" role="img" aria-label={plural(flow.lives, messages.lesson.lives)}>
            <HeartIcon weight="fill" aria-hidden="true" />
            {flow.lives}
          </span>
        )}
      </div>
      <div className="lr-stage" ref={stage} key={turn}>
        <QuestionView
          question={question}
          selection={flow.selection}
          onSelect={onSelect}
          checked={checked}
          framing={framing}
        />
        {checked ? null : (
          <HintPanel
            question={question}
            framing={framing}
            contacts={view.contacts}
            assistantTo={view.lives === null ? null : assistantRoute(view.track.id)}
          />
        )}
      </div>
      <div className={footLook}>
        <div className="lr-foot-inner">
          <div aria-live="polite">
            {checked ? (
              <Feedback question={question} correct={correct} framing={framing} lives={flow.lives} />
            ) : null}
          </div>
          {!checked && question.kind === 'judge' ? (
            <JudgeButtons selection={flow.selection} framing={framing} onSelect={onSelect} />
          ) : null}
          {!checked && question.kind === 'challenge' ? (
            <p className="lr-foot-note">{markedText(flow.selection.items.length, framing)}</p>
          ) : null}
          {checkFailed ? (
            <p className="lr-verdict-text" role="alert">
              {messages.lesson.checkError}
            </p>
          ) : null}
        </div>
        {checked ? (
          <Button variant="primary" size="lg" className="lr-foot-button" onClick={onNext}>
            {correct ? messages.lesson.next : messages.lesson.understood}
          </Button>
        ) : (
          <Button
            variant="primary"
            size="lg"
            className="lr-foot-button"
            disabled={!hasSelection(question, flow.selection) || busy}
            onClick={onCheck}
          >
            {messages.lesson.check}
          </Button>
        )}
      </div>
    </div>
  )
}

function Locked({ trackId }: { trackId: string }) {
  return (
    <EmptyState
      icon={LockSimpleIcon}
      title={messages.lesson.locked.title}
      text={messages.lesson.locked.text}
      action={<ButtonLink to={trackRoute(trackId)}>{messages.lesson.locked.back}</ButtonLink>}
    />
  )
}

export function LessonPage() {
  const { trackId = '', lessonId = '' } = useParams()
  const load = useMemo(() => loadLesson(trackId, lessonId), [trackId, lessonId])
  const resource = useResource(load)
  useEffect(() => {
    if (resource.status === 'ready') document.title = pageTitle(resource.data.lesson.title)
  }, [resource])
  const locked =
    resource.status === 'error' && resource.error instanceof ApiError && resource.error.status === 409
  return (
    <div className="e-body lr-body lr-lesson-body">
      {locked ? (
        <Locked trackId={trackId} />
      ) : (
        <ResourceView
          resource={resource}
          loading={messages.loading}
          shape="lesson"
          error={{ title: messages.lesson.loadError, ...messages.failure }}
        >
          {(view) =>
            view.lesson.linkedTrackId ? (
              <Navigate to={trackRoute(view.lesson.linkedTrackId)} replace />
            ) : (
              <LessonRunner key={`${view.track.id}/${view.lesson.id}`} view={view} />
            )
          }
        </ResourceView>
      )}
    </div>
  )
}
