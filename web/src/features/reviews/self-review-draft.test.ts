import { describe, expect, it } from 'vitest'
import { starterModel } from '../../../../src/reviews/performance/model.js'
import { PerformanceRequestError } from './performance-api.js'
import { exampleSelfReviews } from './performance-example.js'
import { startingContent } from './performance-review.js'
import { selfRoute } from './review-routes.js'
import {
  changedMeanwhile,
  closingPart,
  criterionValue,
  evidenceOf,
  keepSaved,
  leftToPerson,
  partOf,
  withCriterion,
} from './self-review-draft.js'

const review = () => {
  const [first] = exampleSelfReviews()
  if (!first) throw new Error('the example has a self review')
  return first
}

describe('the draft that is kept while the person answers', () => {
  it('sends nothing when nothing changed', async () => {
    const sent: string[] = []
    const keeper = keepSaved('a', async (value) => sent.push(value))
    expect(await keeper.flush()).toEqual({ ok: true })
    expect(await keeper.flush()).toEqual({ ok: true })
    expect(sent).toEqual([])
  })

  it('sends one at a time, and the last change always arrives', async () => {
    const sent: string[] = []
    const gates: (() => void)[] = []
    const keeper = keepSaved('a', (value) => {
      sent.push(value)
      return new Promise<void>((open) => gates.push(open))
    })
    keeper.change('b')
    const first = keeper.flush()
    keeper.change('c')
    keeper.change('d')
    const second = keeper.flush()
    expect(sent).toEqual(['b'])
    gates[0]?.()
    await Promise.resolve()
    await Promise.resolve()
    expect(sent).toEqual(['b', 'd'])
    gates[1]?.()
    expect(await first).toEqual({ ok: true })
    expect(await second).toEqual({ ok: true })
  })

  it('keeps what failed and sends it again', async () => {
    const sent: string[] = []
    let down = true
    const keeper = keepSaved('a', async (value) => {
      sent.push(value)
      if (down) throw new Error('offline')
    })
    keeper.change('b')
    expect(await keeper.flush()).toMatchObject({ ok: false })
    down = false
    expect(await keeper.flush()).toEqual({ ok: true })
    expect(sent).toEqual(['b', 'b'])
  })

  it('forgets what the server no longer takes', async () => {
    const sent: string[] = []
    const keeper = keepSaved('a', async (value) => sent.push(value))
    keeper.change('b')
    keeper.drop()
    expect(await keeper.flush()).toEqual({ ok: true })
    expect(sent).toEqual([])
  })

  it('tells a review that moved on from a request that failed', () => {
    expect(changedMeanwhile(new PerformanceRequestError(409, 'invalid_state'))).toBe(true)
    expect(changedMeanwhile(new PerformanceRequestError(404, null))).toBe(true)
    expect(changedMeanwhile(new PerformanceRequestError(500, null))).toBe(false)
    expect(changedMeanwhile(new TypeError('offline'))).toBe(false)
  })
})

describe('the parts of a self review', () => {
  it('finds the criterion and its place, or the closing, from the address', () => {
    expect(partOf(starterModel, null)).toBeNull()
    expect(partOf(starterModel, 'nothing')).toBeNull()
    expect(partOf(starterModel, 'collaboration')).toMatchObject({
      kind: 'criterion',
      at: 3,
      criterion: { name: 'Colaboração' },
    })
    expect(partOf(starterModel, closingPart('toDevelop'))).toEqual({ kind: 'closing', closing: 'toDevelop' })
    expect(selfRoute('r-1')).toBe('/me/reviews/self/r-1')
    expect(selfRoute('r-1', closingPart('strongest'))).toBe('/me/reviews/self/r-1?part=closing-strongest')
  })

  it('changes one criterion and leaves the others as they were', () => {
    const before = startingContent(starterModel, review())
    const after = withCriterion(before, 'autonomy', { level: 'above' })
    expect(criterionValue(after, 'autonomy')).toEqual({
      level: 'above',
      text: criterionValue(before, 'autonomy').text,
    })
    expect(criterionValue(after, 'result')).toEqual(criterionValue(before, 'result'))
    expect(criterionValue(after, 'nothing')).toEqual({ level: null, text: '' })
  })

  it('says a criterion is with the person only while it is empty and without a record', () => {
    const draft = review().suggestion
    if (!draft) throw new Error('the example has a draft')
    const blank = {
      ...draft,
      criteria: draft.criteria.map((criterion) =>
        criterion.key === 'result' ? { key: 'result', level: null, text: '', evidence: [] } : criterion,
      ),
    }
    expect(leftToPerson(blank, 'result', { level: null, text: '' })).toBe(true)
    expect(leftToPerson(blank, 'result', { level: null, text: 'Um exemplo.' })).toBe(false)
    expect(leftToPerson(blank, 'result', { level: 'meets', text: '' })).toBe(false)
    expect(leftToPerson(draft, 'result', { level: null, text: '' })).toBe(false)
    expect(evidenceOf(blank, 'result')).toEqual([])
    expect(evidenceOf(draft, 'result')).toHaveLength(2)
    expect(evidenceOf(null, 'result')).toEqual([])
  })
})
