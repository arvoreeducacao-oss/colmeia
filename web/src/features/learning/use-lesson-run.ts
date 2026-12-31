import { useState } from 'react'
import {
  type Answer,
  checkAnswer,
  completeLesson,
  type LessonDone,
  type LessonView,
  type SurveyValues,
} from './api.js'
import {
  advance,
  currentQuestion,
  hasSelection,
  isFinished,
  isOutOfLives,
  judge,
  type LessonFlow,
  select,
  startFlow,
} from './lesson-flow.js'
import { useVisit } from './use-visit.js'

export type Saving =
  { status: 'idle' } | { status: 'saving' } | { status: 'failed' } | { status: 'done'; done: LessonDone }

const fresh = (view: LessonView) =>
  startFlow(
    view.lesson.questions.map((item) => item.id),
    view.lives,
  )

export function useLessonRun(
  view: LessonView,
  { initial, initialSaving = { status: 'idle' } }: { initial?: LessonFlow; initialSaving?: Saving } = {},
) {
  const [flow, setFlow] = useState(() => initial ?? fresh(view))
  const [busy, setBusy] = useState(false)
  const [checkFailed, setCheckFailed] = useState(false)
  const [saving, setSaving] = useState<Saving>(initialSaving)
  const [turn, setTurn] = useState(0)
  const [confirmed, setConfirmed] = useState<string[]>([])
  const [survey, setSurvey] = useState<SurveyValues>({})
  const questionId = currentQuestion(flow)
  const asked = view.lesson.questions.find((item) => item.id === questionId)

  useVisit(view.track.id, view.lesson.id, saving.status === 'idle')

  const save = (answers: Record<string, Answer>, values: SurveyValues) => {
    setSaving({ status: 'saving' })
    completeLesson(view.track.id, view.lesson.id, answers, confirmed, values, flow.firstTry.length).then(
      (done) => setSaving({ status: 'done', done }),
      () => setSaving({ status: 'failed' }),
    )
  }

  const onCheck = () => {
    if (busy || !asked || !hasSelection(asked, flow.selection)) return
    setBusy(true)
    setCheckFailed(false)
    checkAnswer(view.track.id, view.lesson.id, asked.id, flow.selection)
      .then(
        (verdict) => setFlow((current) => judge(current, verdict)),
        () => setCheckFailed(true),
      )
      .finally(() => setBusy(false))
  }

  const onNext = () => {
    const next = advance(flow)
    setFlow(next)
    setTurn((current) => current + 1)
    if (isFinished(next)) save(next.answers, survey)
  }

  return {
    flow,
    asked,
    question: flow.verdict?.question ?? asked,
    checked: flow.verdict !== null,
    correct: flow.verdict?.correct ?? false,
    out: isOutOfLives(flow),
    busy,
    checkFailed,
    saving,
    turn,
    confirmed,
    survey,
    onConfirm: setConfirmed,
    onSelect: (selection: Answer) => setFlow((current) => select(current, selection)),
    onCheck,
    onNext,
    onRetry: () => {
      setFlow(fresh(view))
      setTurn((current) => current + 1)
    },
    onFinish: () => save({}, survey),
    onFinishSurvey: (values: SurveyValues) => {
      setSurvey(values)
      save({}, values)
    },
    onRetrySave: () => save(flow.answers, survey),
  }
}

export type LessonRun = ReturnType<typeof useLessonRun>
