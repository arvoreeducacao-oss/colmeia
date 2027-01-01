import type { Level, ReviewContent, ReviewModel } from '../../../../src/reviews/performance/model.js'
import { type Draft, PerformanceRequestError } from './performance-api.js'
import { examplesAsked } from './performance-review.js'

export type Kept = { ok: true } | { ok: false; error: unknown }

export function keepSaved<T>(first: T, save: (value: T) => Promise<unknown>) {
  let latest = first
  let kept = first
  let running: Promise<Kept> | null = null
  const run = async (): Promise<Kept> => {
    try {
      while (kept !== latest) {
        const sending = latest
        await save(sending)
        kept = sending
      }
      return { ok: true }
    } catch (error) {
      return { ok: false, error }
    } finally {
      running = null
    }
  }
  return {
    change(next: T) {
      latest = next
    },
    flush(): Promise<Kept> {
      if (!running && kept === latest) return Promise.resolve({ ok: true })
      running ??= run()
      return running
    },
    drop() {
      latest = kept
    },
  }
}

export const closings = ['strongest', 'toDevelop'] as const
export type Closing = (typeof closings)[number]

export const closingPart = (closing: Closing) => `closing-${closing}`

export type Part =
  | { kind: 'criterion'; criterion: ReviewModel['criteria'][number]; at: number }
  | { kind: 'closing'; closing: Closing }

export function partOf(model: ReviewModel, name: string | null): Part | null {
  if (name === null) return null
  const closing = closings.find((candidate) => closingPart(candidate) === name)
  if (closing) return { kind: 'closing', closing }
  const index = model.criteria.findIndex(({ key }) => key === name)
  const criterion = model.criteria[index]
  return criterion ? { kind: 'criterion', criterion, at: index + 1 } : null
}

export type CriterionValue = { level: Level | null; text: string }

export function criterionValue(content: ReviewContent, key: string): CriterionValue {
  const found = content.criteria.find((criterion) => criterion.key === key)
  return { level: found?.level ?? null, text: found?.text ?? '' }
}

export const withCriterion = (
  content: ReviewContent,
  key: string,
  patch: Partial<CriterionValue>,
): ReviewContent => ({
  ...content,
  criteria: content.criteria.map((criterion) =>
    criterion.key === key ? { ...criterion, ...patch } : criterion,
  ),
})

export const evidenceOf = (draft: Draft | null, key: string) =>
  draft?.criteria.find((criterion) => criterion.key === key)?.evidence ?? []

export const leftToPerson = (draft: Draft | null, key: string, { level, text }: CriterionValue) =>
  level === null && text.trim() === '' && examplesAsked(draft, key)

export const changedMeanwhile = (error: unknown): boolean =>
  error instanceof PerformanceRequestError && (error.code === 'invalid_state' || error.status === 404)
