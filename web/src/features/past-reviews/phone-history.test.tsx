import type { ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import { renderSignedIn } from '../../app/test-render.js'
import { fixtureSession } from '../../session/fixture-session.js'
import type { PastOverview } from './api.js'
import { exampleFeedback, exampleOverviews, exampleReview, exampleReviews } from './example.js'
import { feature } from './feature.js'
import {
  feedbackHeading,
  HistoryView,
  PastFeedbackView,
  PastReviewView,
  TeamHistoryView,
} from './phone-history.js'

vi.mock('../../phone/use-phone.js', () => ({ usePhone: () => true }))

const me = fixtureSession.person.id
const show = (node: ReactNode, at = '/me/reviews/history') =>
  renderToStaticMarkup(<MemoryRouter initialEntries={[at]}>{node}</MemoryRouter>)
const list = (at?: string, data: PastOverview = exampleOverviews.mine) =>
  show(<HistoryView data={data} readerId={me} />, at)

const teamPath = '/me/team/reviews/history'
const team = (at = teamPath) => show(<TeamHistoryView reviews={exampleReviews} />, at)

describe('the history of the team on the phone', () => {
  it('lists each review with the person, the cycle and where it stands', () => {
    const html = team()
    expect(html).toContain('5 avaliações, de 2022 a 2026.')
    expect(html).toContain('Avaliação 2026, entregue')
    expect(html).toContain('Avaliação 2026, não entregue à pessoa')
    expect(html).toContain('Avaliação 2023, saiu da empresa')
    expect(html).toContain(`href="${teamPath}/reviews/1"`)
    expect(html.indexOf('Avaliação 2026')).toBeLessThan(html.indexOf('Avaliação 2022'))
  })

  it('finds a person without the accents and keeps only the chosen cycle', () => {
    const one = team(`${teamPath}?q=tomas`)
    expect(one).toContain('Tomás Figueira')
    expect(one).not.toContain('Rafaela Monteiro')
    const cycle = team(`${teamPath}?cycle=2023`)
    expect(cycle).toContain('Dora Camargo')
    expect(cycle).not.toContain('Lívia Sampaio')
    expect(team(`${teamPath}?q=ninguem`)).toContain('Nada com esses filtros.')
  })

  it('asks for a cycle only when there is more than one', () => {
    expect(team()).toContain('Todos os ciclos')
    const html = show(<TeamHistoryView reviews={exampleReviews.slice(0, 2)} />, teamPath)
    expect(html).not.toContain('Todos os ciclos')
  })

  it('opens the list and a review of the team in the phone frame', () => {
    for (const path of ['', '/reviews/1']) {
      const html = renderSignedIn(`${teamPath}${path}`, fixtureSession, [feature])
      expect(html).toContain('data-place="inner"')
      expect(html).toContain('phn-bones')
    }
  })
})

describe('the history of the previous system on the phone', () => {
  it('lists the reviews from the newest, with their period', () => {
    const html = list()
    expect(html).toContain('2 avaliações, de 2023 a 2026.')
    expect(html.indexOf('Avaliação 2026')).toBeLessThan(html.indexOf('Avaliação 2023'))
    expect(html).toContain('1 de janeiro a 30 de junho de 2026')
    expect(html).toContain('href="/me/reviews/history/reviews/11"')
    expect(html).not.toContain('Todos os tipos')
  })

  it('says who gave and who received each feedback, and filters by kind', () => {
    const html = list('/me/reviews/history?tab=feedbacks')
    expect(html).toContain('2 feedbacks, em 2026.')
    expect(html).toContain('Recebido de Ícaro Bastos')
    expect(html).toContain('Dado para Rafaela Monteiro')
    expect(html).toContain('Todos os tipos')
    const one = list('/me/reviews/history?tab=feedbacks&kind=constructive')
    expect(one).toContain('1 feedback, em 2026.')
    expect(one).not.toContain('Recebido de Ícaro Bastos')
  })

  it('does not open a feedback that came without its text', () => {
    const [first] = exampleOverviews.mine.feedbacks
    if (!first) throw new Error('the example has a feedback')
    const html = list(undefined, { reviews: [], feedbacks: [{ ...first, hasText: false }], surveys: null })
    expect(html).toContain('Positivo, 4 de maio de 2026, sem o texto')
    expect(html).not.toContain('href=')
    expect(html).not.toContain('role="radiogroup"')
  })

  it('shows the average, each score and who wrote each comment', () => {
    const html = show(<PastReviewView review={exampleReview} />)
    expect(html).toContain('<dt>média, de 5, atende</dt><dd>3,6</dd>')
    expect(html).toContain('<dt>perguntas</dt><dd>2</dd>')
    expect(html).toContain('Própria 4,0, liderança 3,5, média 3,7')
    expect(html).toContain('Ícaro Bastos')
  })

  it('leaves out the scores and the author that did not come', () => {
    const [criterion] = exampleReview.result.criteria
    if (!criterion) throw new Error('the example has a criterion')
    const html = show(
      <PastReviewView
        review={{
          ...exampleReview,
          result: {
            average: null,
            zone: null,
            scaleMax: null,
            criteria: [
              {
                ...criterion,
                self: null,
                average: null,
                comments: [{ text: 'Sem nome.', author: null }, { text: 'Sem campo.' }],
              },
            ],
          },
        }}
      />,
    )
    expect(html).not.toContain('média')
    expect(html).toContain('Liderança 3,5')
    expect(html).toContain('<dt>pergunta</dt><dd>1</dd>')
    expect(html.split('Autoria não registrada')).toHaveLength(2)
  })

  it('writes the feedback from the side of who reads it', () => {
    const mine = { ...exampleFeedback, receiver: { id: me, name: 'Marta', left: false } }
    expect(feedbackHeading(mine, me).title).toBe('De Ícaro Bastos para você')
    expect(feedbackHeading({ ...mine, giver: null }, me).title).toBe('Anônimo para você')
    expect(feedbackHeading(exampleFeedback, me).title).toBe('De você para Rafaela Monteiro')
    expect(show(<PastFeedbackView feedback={{ ...mine, text: null }} readerId={me} />)).toContain(
      'O texto não veio do sistema anterior.',
    )
  })

  it('opens every screen of the person in the phone frame', () => {
    for (const path of ['', '/reviews/1', '/feedbacks/1']) {
      const html = renderSignedIn(`/me/reviews/history${path}`, fixtureSession, [feature])
      expect(html).toContain('data-place="inner"')
      expect(html).toContain('phn-bones')
    }
  })
})
