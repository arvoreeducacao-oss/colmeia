import { ApiError } from '../../api/fetch-json.js'
import { interpolate, plural } from '../../i18n/format.js'
import type { IntakeQuestion, OpeningDraft, RequestedOpening } from './api/schemas.js'
import { formatPay } from './format.js'
import { messages } from './messages.js'

const text = messages.openingRequest

export type RequestFailure = keyof typeof text.failed

export function failureOf(error: unknown): RequestFailure {
  if (error instanceof ApiError && error.status === 403) return 'forbidden'
  if (error instanceof ApiError && error.status === 503) return 'agent'
  return 'other'
}

export function openQuestions(opening: RequestedOpening): IntakeQuestion[] {
  if (opening.status !== 'intake') return []
  const answered = new Set(opening.answers.map((answer) => answer.questionId))
  return opening.questions.filter((question) => !answered.has(question.id))
}

export function answerOf(opening: RequestedOpening, questionId: string): string | null {
  return opening.answers.find((answer) => answer.questionId === questionId)?.answer ?? null
}

export function subtitleOf(opening: RequestedOpening): string {
  return [
    opening.teamName,
    plural(opening.headcount, text.draft.headcount),
    opening.hiringManager ? interpolate(text.draft.leader, { name: opening.hiringManager.name }) : null,
  ]
    .filter(Boolean)
    .join(' · ')
}

export function leaderFromRequest(opening: RequestedOpening): boolean {
  return (
    opening.hiringManager !== null &&
    opening.requestedBy !== null &&
    opening.hiringManager.id !== opening.requestedBy.id
  )
}

export function workplaceOf(workplace: OpeningDraft['workplace']): string {
  const days =
    workplace.mode === 'hybrid' && workplace.onsiteDays !== null
      ? plural(workplace.onsiteDays, text.draft.onsiteDays)
      : null
  const place = [text.workplace[workplace.mode], workplace.city].filter(Boolean).join(' em ')
  return days ? `${place}, ${days}` : place
}

export function readSteps(opening: RequestedOpening): string[] {
  return [
    interpolate(text.steps.read, { title: opening.title }),
    opening.teamName ? interpolate(text.steps.team, { team: opening.teamName }) : null,
    plural(openQuestions(opening).length, text.steps.missing),
  ].filter((step): step is string => step !== null)
}

export function draftSteps(opening: RequestedOpening): string[] {
  const draft = opening.draft
  if (!draft) return []
  return [
    opening.answers.length > 0 ? text.steps.answers : null,
    draft.pay ? interpolate(text.steps.pay, { pay: formatPay(draft.pay) }) : text.steps.noPay,
    text.steps.summary,
    plural(opening.stages.length, text.steps.stages),
  ].filter((step): step is string => step !== null)
}

const draftLabels: [string, keyof OpeningDraft][] = [
  [text.draft.workplace, 'workplace'],
  [text.draft.contract, 'contract'],
  [text.draft.pay, 'pay'],
  [text.draft.role, 'title'],
  [text.draft.team, 'teamName'],
]

export const outlineFields = ['workplace', 'contract', 'pay'] as const
type OutlineField = (typeof outlineFields)[number]

export const outlineLabel: Record<OutlineField, string> = {
  workplace: text.draft.workplace,
  contract: text.draft.contract,
  pay: text.draft.pay,
}

const sameLabel = (left: string | null | undefined, right: string) =>
  (left ?? '')
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .trim()
    .toLowerCase() ===
  right
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .trim()
    .toLowerCase()

export function extraQuestions(
  opening: RequestedOpening,
  pieces: Partial<OpeningDraft> = {},
): IntakeQuestion[] {
  const draft: Partial<OpeningDraft> = opening.draft ?? pieces
  const covered = [
    ...outlineFields.map((field) => outlineLabel[field]),
    ...draftLabels.filter(([, field]) => draft[field] !== undefined).map(([label]) => label),
  ]
  return opening.questions.filter((question) => !covered.some((label) => sameLabel(question.field, label)))
}

export function questionFor(opening: RequestedOpening, label: string): IntakeQuestion | null {
  return opening.questions.find((candidate) => sameLabel(candidate.field, label)) ?? null
}

export function answeredFor(opening: RequestedOpening, label: string): boolean {
  const question = questionFor(opening, label)
  return question ? opening.answers.some((answer) => answer.questionId === question.id) : false
}

export function outlineValue(draft: Partial<OpeningDraft>, field: OutlineField): string | null {
  if (field === 'workplace') return draft.workplace ? workplaceOf(draft.workplace) : null
  if (field === 'contract') {
    if (draft.contract === undefined) return null
    return draft.contract ? text.contract[draft.contract] : text.draft.notSet
  }
  if (draft.pay === undefined) return null
  return draft.pay ? formatPay(draft.pay) : text.draft.payOpen
}
