import { describe, expect, it } from 'vitest'
import { fixtureSession } from '../../session/fixture-session.js'
import { exampleReviewsToSign, exampleSelfReviews } from './performance-example.js'
import { exampleList, probationExamples } from './probation-example.js'
import { probationItems, reviewToSignItems, selfReviewItems } from './today.js'

describe('reviews in Hoje', () => {
  it('asks for the self review with its deadline, and never shows what is written in it', () => {
    const items = selfReviewItems(exampleSelfReviews())
    expect(items).toMatchObject([
      {
        title: 'Autoavaliação',
        detail: 'Avaliação do 2º semestre, até 20 de dez',
        to: '/me/reviews/self/7a9c1e3f-5b6d-4f8a-9c2e-4b6d8f0a2c66',
        lead: {
          topic: 'Falta a sua autoavaliação',
          text: 'O prazo é 20 de dez. O rascunho da IA já está pronto para você revisar.',
        },
      },
    ])
    expect(JSON.stringify(items)).not.toContain('roteiro de ligação')
  })

  it('leaves the draft out of the text when there is none', () => {
    const [review] = exampleSelfReviews()
    if (!review) throw new Error('the example has a self review')
    expect(selfReviewItems([{ ...review, suggestion: null }])[0]?.lead).toMatchObject({
      text: 'O prazo é 20 de dez.',
    })
    expect(selfReviewItems([{ ...review, status: 'signed' }])).toEqual([])
  })

  it('names who waits for the signature and opens that review, without its result', () => {
    const [waiting] = exampleReviewsToSign()
    if (!waiting) throw new Error('the example has a review to sign')
    const [item] = reviewToSignItems([waiting])
    expect(item).toMatchObject({
      title: 'Avaliação de Caetano Ribas',
      detail: 'Assinar até 20 de dez',
      to: `/me/team/reviews/${waiting.cycleId}?review=${waiting.row.id}`,
    })
    expect(Object.keys(item ?? {}).toSorted()).toEqual([
      'detail',
      'due',
      'id',
      'lead',
      'person',
      'title',
      'to',
    ])
    expect(reviewToSignItems([{ ...waiting, row: { ...waiting.row, person: null } }])).toEqual([])
  })

  it('asks for the decision of an experience only from the direct leader', () => {
    const periods = exampleList('open', fixtureSession)
    const leaderId = probationExamples.diego.leader?.id ?? ''
    const items = probationItems(periods, leaderId)
    expect(items).toHaveLength(1)
    expect(items[0]).toMatchObject({
      detail: 'Decidir até 24 de dez',
      to: `/me/team/people/${probationExamples.diego.person?.id}/probation`,
    })
    expect(JSON.stringify(items)).not.toMatch(/risk|reading/)
    expect(probationItems(periods, 'someone-else')).toEqual([])
  })
})
