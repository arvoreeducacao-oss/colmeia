import { holdReload, releaseReload } from '../../app/reload-hold.js'
import type { LessonView } from './api.js'
import type { LessonFlow } from './lesson-flow.js'

const paused = new Map<string, LessonFlow>()

const keyOf = (view: LessonView) => `${view.track.id}/${view.lesson.id}`

export function pauseLesson(view: LessonView, flow: LessonFlow): void {
  paused.set(keyOf(view), flow)
  holdReload(keyOf(view))
}

export function pausedLesson(view: LessonView): LessonFlow | undefined {
  const flow = paused.get(keyOf(view))
  const known = new Set(view.lesson.questions.map((question) => question.id))
  return flow?.total === known.size && flow.queue.every((id) => known.has(id)) ? flow : undefined
}

export function forgetLesson(view: LessonView): void {
  paused.delete(keyOf(view))
  releaseReload(keyOf(view))
}
