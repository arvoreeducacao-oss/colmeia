import { type FormEvent, type ReactNode, useEffect, useRef, useState } from 'react'
import { Navigate, useNavigate, useParams } from 'react-router'
import { ApiError } from '../../api/fetch-json.js'
import { announceChange } from '../../api/use-resource.js'
import { interpolate, plural } from '../../i18n/format.js'
import { haptic } from '../../phone/app-bridge.js'
import { BarSlot } from '../../phone/bar-slot.js'
import { PhoneTrouble } from '../../phone/trouble.js'
import { pageTitle } from '../../shell/page-header.js'
import { Bone } from '../../ui/bone.js'
import { Button } from '../../ui/button.js'
import { Checkbox } from '../../ui/checkbox.js'
import {
  ArrowSquareOutIcon,
  CheckCircleIcon,
  ClipboardTextIcon,
  FileTextIcon,
  HeartIcon,
  LockSimpleIcon,
  MonitorPlayIcon,
  XCircleIcon,
} from '../../ui/icons.js'
import { RadioGroup } from '../../ui/radio-group.js'
import { useReloadable } from '../time/use-reloadable.js'
import {
  type LessonVideo,
  type LessonView,
  lessonFile,
  loadLesson,
  type Question,
  type SurveyQuestion,
  type SurveyValues,
} from './api.js'
import { buildMessages } from './build-messages.js'
import { feedbackTitle, rightAnswerText } from './feedback.js'
import { answeredCount, hasSelection, type LessonFlow } from './lesson-flow.js'
import { forgetLesson, pausedLesson, pauseLesson } from './lesson-pause.js'
import { messages } from './messages.js'
import { assistantRoute, trackRoute } from './my-tracks-page.js'
import { PhoneHint } from './phone-hint.js'
import {
  Clues,
  PhoneLessonDone,
  PhoneLessonSaving,
  PhoneLessonStop,
  PhoneOutOfLives,
} from './phone-lesson-end.js'
import { JudgeChoice, LessonHead, PhoneQuestion } from './phone-question.js'
import { phoneTracksMessages } from './phone-tracks-messages.js'
import { markedText } from './question-view.js'
import { missingScores, OpenQuestion, scale } from './survey-lesson.js'
import { surveyMessages } from './survey-messages.js'
import { type LessonRun, type Saving, useLessonRun } from './use-lesson-run.js'
import { LinkedVideo, Player } from './video-lesson.js'
import './phone-tracks.css'

function LessonBar({ flow }: { flow: LessonFlow }) {
  const answered = answeredCount(flow)
  return (
    <BarSlot>
      <div className="phn-bar-fill tk-run">
        <span
          className="tk-bar"
          role="progressbar"
          aria-label={messages.lesson.progressLabel}
          aria-valuemin={0}
          aria-valuemax={flow.total}
          aria-valuenow={answered}
        >
          <i style={{ width: `${flow.total === 0 ? 0 : (100 * answered) / flow.total}%` }} />
        </span>
        <span className="tk-run-count">
          {interpolate(messages.lesson.progress, { done: answered, total: flow.total })}
        </span>
        {flow.lives === null ? null : (
          <span className="tk-run-lives" role="img" aria-label={plural(flow.lives, messages.lesson.lives)}>
            <HeartIcon weight="fill" aria-hidden="true" />
            {flow.lives}
          </span>
        )}
      </div>
    </BarSlot>
  )
}

function Verdict({ view, run, question }: { view: LessonView; run: LessonRun; question: Question }) {
  const { correct } = run
  const answer = correct ? null : rightAnswerText(question)
  const Icon = correct ? CheckCircleIcon : XCircleIcon
  return (
    <div className={correct ? 'tk-verdict' : 'tk-verdict is-wrong'}>
      <div className="tk-verdict-text">
        <h3>
          <Icon weight="fill" aria-hidden="true" />
          {feedbackTitle(question, correct, view.unit.framing)}
        </h3>
        {answer ? <p className="tk-verdict-answer">{answer}</p> : null}
        <Clues question={question} />
        {correct ? null : (
          <p>{run.flow.lives === 0 ? messages.lesson.lastLife : messages.lesson.comesBack}</p>
        )}
      </div>
      <Button variant="primary" onClick={run.onNext}>
        {correct ? messages.lesson.next : messages.lesson.understood}
      </Button>
    </div>
  )
}

function Asking({ view, run, question }: { view: LessonView; run: LessonRun; question: Question }) {
  const { flow, checked, turn } = run
  const { framing } = view.unit
  const navigate = useNavigate()
  const stage = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (turn === 0) return
    window.scrollTo(0, 0)
    stage.current?.querySelector<HTMLElement>('.tk-prompt')?.focus({ preventScroll: true })
  }, [turn])

  const onSelect: LessonRun['onSelect'] = (selection) => {
    haptic('pick')
    run.onSelect(selection)
  }

  return (
    <div className="tk-lesson">
      <LessonBar flow={flow} />
      <div className="tk-stage" ref={stage} key={turn}>
        <PhoneQuestion
          question={question}
          selection={flow.selection}
          onSelect={onSelect}
          checked={checked}
          framing={framing}
        />
        {checked ? null : (
          <PhoneHint
            question={question}
            framing={framing}
            contacts={view.contacts}
            onAskAgent={
              view.lives === null
                ? undefined
                : () => {
                    pauseLesson(view, flow)
                    navigate(assistantRoute(view.track.id))
                  }
            }
          />
        )}
      </div>
      <div className="tk-answer" aria-live="polite">
        {checked ? <Verdict view={view} run={run} question={question} /> : null}
      </div>
      {checked ? null : (
        <div className="tk-foot">
          {question.kind === 'judge' ? (
            <JudgeChoice selection={flow.selection} framing={framing} onSelect={onSelect} />
          ) : null}
          {question.kind === 'challenge' ? (
            <p className="tk-foot-note">{markedText(flow.selection.items.length, framing)}</p>
          ) : null}
          {run.checkFailed ? (
            <p className="tk-foot-problem" role="alert">
              {messages.lesson.checkError}
            </p>
          ) : null}
          <Button
            variant="primary"
            disabled={!hasSelection(question, flow.selection) || run.busy}
            onClick={run.onCheck}
          >
            {messages.lesson.check}
          </Button>
        </div>
      )}
    </div>
  )
}

function FinishFoot({
  label,
  ready = true,
  pending,
  onFinish,
}: {
  label: string
  ready?: boolean
  pending?: string
  onFinish?: () => void
}) {
  return (
    <div className="tk-foot">
      {ready ? null : (
        <p className="tk-foot-note" id="tk-pending">
          {pending}
        </p>
      )}
      <Button
        type={onFinish ? 'button' : 'submit'}
        variant="primary"
        disabled={!ready}
        aria-describedby={ready ? undefined : 'tk-pending'}
        onClick={onFinish}
      >
        {label}
      </Button>
    </div>
  )
}

function Material({ url, title, detail }: { url: string; title: string; detail: string | null }) {
  return (
    <a className="phn-row tk-material" href={url} target="_blank" rel="noreferrer">
      <FileTextIcon weight="bold" aria-hidden="true" />
      <span className="phn-row-text">
        <span className="phn-row-title tk-wrap">{title}</span>
        {detail ? <span className="phn-row-detail tk-anywhere">{detail}</span> : null}
      </span>
      <ArrowSquareOutIcon className="tk-lock" weight="bold" aria-hidden="true" />
      <span className="e-visually-hidden">, {buildMessages.lesson.opensTab}</span>
    </a>
  )
}

function TextHead({
  view,
  icon,
  topic,
  note,
}: {
  view: LessonView
  icon: ReactNode
  topic: string
  note?: ReactNode
}) {
  return (
    <LessonHead icon={icon} topic={topic} title={view.lesson.title}>
      {view.lesson.tip ? <p className="tk-text-line">{view.lesson.tip}</p> : null}
      {note}
    </LessonHead>
  )
}

function PhoneVideo({ view, video, run }: { view: LessonView; video: LessonVideo; run: LessonRun }) {
  const text = messages.lesson.video
  const { confirmed } = run
  return (
    <div className="tk-lesson">
      <div className="tk-video">
        {video.url ? (
          <LinkedVideo title={view.lesson.title} url={video.url} />
        ) : (
          <Player view={view} video={video} />
        )}
      </div>
      <TextHead
        view={view}
        icon={<MonitorPlayIcon weight="bold" aria-hidden="true" />}
        topic={interpolate(text.eyebrow, { minutes: plural(video.minutes, messages.minutes) })}
      />
      {video.materials.length > 0 ? (
        <section aria-labelledby="tk-materials">
          <h3 className="phn-group-title" id="tk-materials">
            {text.materials}
          </h3>
          <ul className="phn-rows tk-materials">
            {video.materials.map((material) => (
              <li key={material.id}>
                <Material
                  url={material.url ?? lessonFile(view.track.id, view.lesson.id, material.id)}
                  title={material.title}
                  detail={material.detail}
                />
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {video.confirmations.length > 0 ? (
        <fieldset className="tk-confirm">
          <legend className="phn-group-title">{text.confirm}</legend>
          {video.confirmations.map((item) => (
            <Checkbox
              key={item.id}
              checked={confirmed.includes(item.id)}
              onChange={(on) => {
                haptic('pick')
                run.onConfirm(on ? [...confirmed, item.id] : confirmed.filter((id) => id !== item.id))
              }}
            >
              <span>{item.text}</span>
            </Checkbox>
          ))}
        </fieldset>
      ) : null}
      <FinishFoot
        label={text.finish}
        pending={text.pending}
        ready={video.confirmations.every((item) => confirmed.includes(item.id))}
        onFinish={run.onFinish}
      />
    </div>
  )
}

function PhoneReading({ view, url, onFinish }: { view: LessonView; url: string; onFinish: () => void }) {
  const text = buildMessages.lesson
  return (
    <div className="tk-lesson">
      <TextHead view={view} icon={<FileTextIcon weight="bold" aria-hidden="true" />} topic={text.material} />
      <div className="tk-reading">
        <Material url={url} title={text.open} detail={URL.canParse(url) ? new URL(url).hostname : null} />
      </div>
      <FinishFoot label={text.finish} onFinish={onFinish} />
    </div>
  )
}

function PhoneSurvey({
  view,
  questions,
  run,
}: {
  view: LessonView
  questions: readonly SurveyQuestion[]
  run: LessonRun
}) {
  const text = surveyMessages.lesson
  const [values, setValues] = useState<SurveyValues>(run.survey)
  const set = (id: string, value: number | string) => setValues((current) => ({ ...current, [id]: value }))
  const ready = missingScores(questions, values) === 0
  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (ready) run.onFinishSurvey(values)
  }
  return (
    <form className="tk-lesson" onSubmit={submit}>
      <TextHead
        view={view}
        icon={<ClipboardTextIcon weight="bold" aria-hidden="true" />}
        topic={surveyMessages.kind}
        note={
          <>
            <p className="tk-text-line" role="note">
              {text.warning} {text.once}
            </p>
            {questions.some((question) => question.kind === 'score') ? (
              <p className="tk-scale">{text.scale}</p>
            ) : null}
          </>
        }
      />
      <div className="tk-survey">
        {questions.map((question) => {
          const value = values[question.id]
          return question.kind === 'score' ? (
            <RadioGroup
              key={question.id}
              className="tk-score"
              label={question.text}
              look="plain"
              required
              options={scale.map((score) => ({ value: score, label: score, className: 'tk-score-option' }))}
              value={typeof value === 'number' ? (String(value) as (typeof scale)[number]) : null}
              onChange={(score) => {
                haptic('pick')
                set(question.id, Number(score))
              }}
            />
          ) : (
            <OpenQuestion
              key={question.id}
              question={question}
              value={typeof value === 'string' ? value : ''}
              onChange={(answer) => set(question.id, answer)}
            />
          )
        })}
      </div>
      <FinishFoot label={text.send} pending={text.pending} ready={ready} />
    </form>
  )
}

export function PhoneLessonRunner({
  view,
  initial,
  initialSaving,
}: {
  view: LessonView
  initial?: LessonFlow
  initialSaving?: Saving
}) {
  const [kept] = useState(() => initial ?? pausedLesson(view))
  const run = useLessonRun(view, { initial: kept, initialSaving })
  const { saving, question, flow } = run
  const { lesson, track } = view
  const { verdict } = flow
  const done = saving.status === 'done'

  useEffect(() => forgetLesson(view), [view])

  useEffect(() => {
    if (verdict) haptic(verdict.correct ? 'done' : 'wrong')
  }, [verdict])

  useEffect(() => {
    if (!done) return
    window.scrollTo(0, 0)
    haptic('done')
    announceChange()
  }, [done])

  if (saving.status === 'done') return <PhoneLessonDone view={view} done={saving.done} flow={flow} />
  if (saving.status === 'saving') return <PhoneLessonSaving />
  if (saving.status === 'failed') {
    return (
      <PhoneTrouble
        title={lesson.survey ? surveyMessages.lesson.saveError : messages.lesson.saveError}
        {...messages.failure}
        onRetry={run.onRetrySave}
      />
    )
  }
  if (lesson.video) return <PhoneVideo view={view} video={lesson.video} run={run} />
  if (lesson.material) {
    return <PhoneReading view={view} url={lesson.material.url} onFinish={run.onFinish} />
  }
  if (lesson.survey) {
    if (view.done) {
      return (
        <PhoneLessonStop
          icon={CheckCircleIcon}
          title={surveyMessages.lesson.answered.title}
          text={surveyMessages.lesson.answered.text}
          trackId={track.id}
        />
      )
    }
    return <PhoneSurvey view={view} questions={lesson.survey.questions} run={run} />
  }
  if (run.out) return <PhoneOutOfLives trackId={track.id} onRetry={run.onRetry} />
  return question ? <Asking view={view} run={run} question={question} /> : <PhoneLessonSaving />
}

function LessonBones() {
  return (
    <div role="status" aria-live="polite" aria-busy="true">
      <span className="e-visually-hidden">{phoneTracksMessages.loading.lesson}</span>
      <div className="phn-bones tk-lesson-bones" aria-hidden="true">
        <Bone width="132px" height={13} />
        <Bone width="92%" height={20} />
        <Bone width="56%" height={20} />
        <Bone className="tk-card-bone" />
        <Bone width="142px" height={44} />
      </div>
    </div>
  )
}

export function PhoneLessonPage() {
  const { trackId = '', lessonId = '' } = useParams()
  const { resource, reload } = useReloadable(() => loadLesson(trackId, lessonId))
  const title = resource.status === 'ready' ? resource.data.lesson.title : null
  useEffect(() => {
    if (title) document.title = pageTitle(title)
  }, [title])
  if (resource.status === 'loading') return <LessonBones />
  if (resource.status === 'error') {
    if (resource.error instanceof ApiError && resource.error.status === 409) {
      return (
        <PhoneLessonStop
          icon={LockSimpleIcon}
          title={messages.lesson.locked.title}
          text={messages.lesson.locked.text}
          trackId={trackId}
        />
      )
    }
    return <PhoneTrouble title={messages.lesson.loadError} {...messages.failure} onRetry={reload} />
  }
  const { linkedTrackId } = resource.data.lesson
  if (linkedTrackId) return <Navigate to={trackRoute(linkedTrackId)} replace />
  return <PhoneLessonRunner view={resource.data} />
}
