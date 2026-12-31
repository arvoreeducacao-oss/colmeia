import { describe, expect, it } from 'vitest'
import { feedbackItems } from './today.js'

describe('feedback in Hoje', () => {
  it('says how many wait, and never who or what', () => {
    expect(feedbackItems({ count: 0 })).toEqual([])
    expect(feedbackItems({ count: 1 })).toMatchObject([
      {
        title: '1 feedback espera o seu ok',
        detail: 'Cada pessoa só recebe depois do seu ok.',
        to: '/me/feedback',
      },
    ])
  })
})
