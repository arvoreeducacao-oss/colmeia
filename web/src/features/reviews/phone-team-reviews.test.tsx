import type { ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { features } from '../../app/features.js'
import { TeamScope } from '../../app/team-scope.js'
import { renderSignedIn } from '../../app/test-render.js'
import { fixtureSession } from '../../session/fixture-session.js'
import { SessionProvider } from '../../session/session-context.js'
import type { CycleDetail, Review, ReviewRow } from './performance-api.js'
import { exampleCycles, performanceExamples } from './performance-example.js'
import { TeamReview } from './phone-team-review.js'
import { PhoneCycle, PhoneCycleList, searchFrom, withSigned } from './phone-team-reviews.js'
import { teamReviewRoute } from './review-routes.js'

vi.mock('../../phone/use-phone.js', () => ({ usePhone: () => true }))

beforeEach(() => {
  vi.useFakeTimers({ now: new Date('2026-12-16T15:00:00Z'), toFake: ['Date'] })
})

afterEach(() => {
  vi.useRealTimers()
})

const today = '2026-12-16'
const { openCycle, draftCycle, diegoReview, ninaReview, pedroReview, murilo } = performanceExamples
const nothing = () => undefined
const show = (node: ReactNode, at = '/me/team/reviews') =>
  renderToStaticMarkup(
    <MemoryRouter initialEntries={[at]}>
      <SessionProvider session={fixtureSession}>
        <TeamScope>{node}</TeamScope>
      </SessionProvider>
    </MemoryRouter>,
  )
const count = (html: string, text: string) => html.split(text).length - 1

const rowOf = (review: Review): ReviewRow => ({
  id: review.id,
  person: review.person,
  reviewer: review.reviewer,
  status: review.status,
  excludedReason: review.excludedReason,
  placement: null,
  proposed: null,
  calibrated: null,
  signedAt: review.signedAt,
  closedAt: review.closedAt,
  selfStatus: review.selfStatus,
})

const cycleOf = (reviews: readonly ReviewRow[]): CycleDetail => {
  const inCycle = reviews.filter(({ status }) => status !== 'excluded')
  const having = (status: ReviewRow['status']) => inCycle.filter((row) => row.status === status).length
  return {
    ...openCycle,
    counts: {
      inCycle: inCycle.length,
      drafting: having('drafting'),
      toSign: having('to_sign'),
      signed: having('signed'),
      closed: having('closed'),
      excluded: reviews.length - inCycle.length,
      selfToSign: 0,
      selfSigned: 0,
    },
    late: [],
    reviews: [...reviews],
  }
}

const people = [rowOf(ninaReview), murilo, rowOf(diegoReview)]
const panel = (review: Review) =>
  show(<TeamReview review={review} today={today} onSigned={nothing} onStale={nothing} />)

describe('the review cycles of the team on the phone', () => {
  it('lists the cycles by state and says which one waits for a signature', () => {
    const toSign = new Map([[openCycle.id, { count: 2 }]])
    const html = show(<PhoneCycleList cycles={exampleCycles()} toSign={toSign} history />)
    expect(html).toContain('1 ciclo aberto, 3 no total.')
    expect(html).toContain('1 de julho a 31 de dezembro de 2026')
    expect(html).toContain('2 avaliações para assinar')
    expect(html).toContain(`href="/me/team/reviews/${openCycle.id}"`)
    expect(html).toContain('href="/me/team/reviews/history"')
    expect(html.indexOf('Abertos')).toBeLessThan(html.indexOf('Rascunhos'))
    expect(html.indexOf('Rascunhos')).toBeLessThan(html.indexOf('Fechados'))
  })

  it('explains an empty list and still leads to the past reviews', () => {
    const html = show(<PhoneCycleList cycles={[]} history />)
    expect(html).toContain('Nenhuma avaliação do seu time')
    expect(html).toContain('href="/me/team/reviews/history"')
    expect(show(<PhoneCycleList cycles={[]} history={false} />)).not.toContain('Histórico')
  })

  it('opens the cycle with how many were signed, the dates and each person', () => {
    const html = show(<PhoneCycle cycle={cycleOf(people)} today={today} />)
    expect(html).toContain('1 de 2 assinadas')
    expect(html).toContain('aria-valuenow="1"')
    expect(html).toContain('até 20 de dez')
    expect(html).toContain('agora')
    expect(html).not.toContain('Rascunhos da IA')
    expect(html).toContain(`href="${teamReviewRoute(openCycle.id, diegoReview.id)}"`)
    expect(html.indexOf(diegoReview.person?.name ?? '-')).toBeLessThan(
      html.indexOf(ninaReview.person?.name ?? '-'),
    )
    expect(html).toContain('Fora do ciclo')
    expect(html).toContain('Entrou há pouco')
    expect(html).not.toContain(murilo.id)
  })

  it('tells that the AI still writes only while it does', () => {
    const html = show(<PhoneCycle cycle={cycleOf([...people, rowOf(pedroReview)])} today={today} />)
    expect(html).toContain('Rascunhos da IA')
    expect(html).toContain('1 em escrita')
    expect(html).toContain('IA escrevendo')
  })

  it('searches only where there are many people, and keeps the search in the address', () => {
    const crowd = Array.from({ length: searchFrom }, (_, index) => ({
      ...rowOf(ninaReview),
      id: `r-${String(index)}`,
      person: ninaReview.person ? { ...ninaReview.person, name: `Pessoa ${String(index)}` } : null,
    }))
    expect(show(<PhoneCycle cycle={cycleOf(people)} today={today} />)).not.toContain('Buscar pessoa')
    const all = cycleOf([...crowd, rowOf(diegoReview)])
    expect(show(<PhoneCycle cycle={all} today={today} />)).toContain('Buscar pessoa')
    const found = show(<PhoneCycle cycle={all} today={today} />, '/me/team/reviews/c?q=pessoa 3')
    expect(found).toContain('Pessoa 3')
    expect(found).not.toContain('Pessoa 4')
    const waiting = show(<PhoneCycle cycle={all} today={today} />, '/me/team/reviews/c?status=to_sign')
    expect(waiting).toContain(diegoReview.person?.name)
    expect(waiting).not.toContain('Pessoa 3')
    expect(show(<PhoneCycle cycle={all} today={today} />, '/me/team/reviews/c?q=zzz')).toContain(
      'Ninguém com esses filtros.',
    )
  })

  it('says why a cycle has nobody yet', () => {
    const draft = show(
      <PhoneCycle cycle={{ ...cycleOf([]), ...draftCycle, status: 'draft' }} today={today} />,
    )
    expect(draft).toContain('O ciclo ainda é um rascunho')
    expect(draft).not.toContain('assinadas')
    expect(show(<PhoneCycle cycle={cycleOf([])} today={today} />)).toContain('Nenhuma avaliação sua para ler')
  })

  it('counts a review as signed as soon as the leader signs it', () => {
    const signed: Review = { ...diegoReview, status: 'signed', signedAt: '2026-12-16T15:00:00.000Z' }
    const next = withSigned(cycleOf(people), signed)
    expect(next.counts).toMatchObject({ toSign: 0, signed: 2 })
    expect(next.reviews.find(({ id }) => id === diegoReview.id)).toMatchObject({
      status: 'signed',
      signedAt: signed.signedAt,
    })
    expect(withSigned(next, signed)).toBe(next)
  })
})

describe('the review of a person of the team on the phone', () => {
  it('puts the level, the suggestion, the self review and the text of each criterion on one page', () => {
    const html = panel(diegoReview)
    expect(html).toContain('Rascunho da IA')
    expect(count(html, 'role="radiogroup"')).toBe(4)
    expect(count(html, '<textarea')).toBe(6)
    expect(html).toContain('a IA sugeriu supera')
    expect(html).toContain('Na autoavaliação: atende')
    expect(html).toContain('O que Diego escreveu')
    expect(html).toContain('2 evidências')
    expect(html).toContain('Assinar pede um nível em cada critério.')
    expect(html).not.toContain('Na calibração')
  })

  it('leaves the level with the leader where the AI found nothing', () => {
    const blank = <T extends { key: string }>(criteria: T[], change: Partial<T>) =>
      criteria.map((criterion) =>
        criterion.key === 'collaboration' ? { ...criterion, ...change } : criterion,
      )
    const { suggestion, content } = diegoReview
    if (!suggestion || !content) throw new Error('the example has a draft')
    const html = panel({
      ...diegoReview,
      suggestion: {
        ...suggestion,
        criteria: blank(suggestion.criteria, { level: null, text: '', evidence: [] }),
      },
      content: { ...content, criteria: blank(content.criteria, { level: null, text: '' }) },
    })
    expect(count(html, 'A IA não achou registro deste critério')).toBe(1)
    expect(html).toContain('Falta o nível de 1 critério.')
    expect(html).toContain('placeholder="Um exemplo do que Diego fez em colaboração"')
  })

  it('reads a signed one without a field, with who signed it and its place in the calibration', () => {
    const html = panel(ninaReview)
    expect(html).not.toMatch(/<textarea|role="radiogroup"|type="submit"/)
    expect(html).toContain(`Assinada por ${ninaReview.signedBy?.name} em 14 de dez.`)
    expect(html).toContain('Desempenho atende · cultura atende')
    expect(html).toContain('proposto pela liderança')
  })

  it('shows the self review next to what the leader signed', () => {
    const html = panel({ ...diegoReview, status: 'signed', canEdit: false, canSign: false })
    expect(html).toContain('Autoavaliação de Diego')
    expect(count(html, 'a IA sugeriu supera')).toBe(1)
    expect(count(html, 'Na autoavaliação: supera')).toBe(3)
  })

  it('waits for the AI and explains who is out of the cycle', () => {
    expect(panel(pedroReview)).toContain('A IA ainda está escrevendo o rascunho desta avaliação.')
    const out = panel({ ...pedroReview, status: 'excluded', excludedReason: 'too_new' })
    expect(out).toContain('Esta pessoa ficou fora do ciclo: entrou há pouco.')
    expect(out).not.toContain('<textarea')
  })

  it('opens the list and the cycle in the phone frame', () => {
    expect(renderSignedIn('/me/team/reviews', fixtureSession, features)).toContain('Avaliações do meu time')
    for (const path of [`/me/team/reviews/${openCycle.id}`, teamReviewRoute(openCycle.id, diegoReview.id)]) {
      const html = renderSignedIn(path, fixtureSession, features)
      expect(html).toContain('data-place="inner"')
      expect(html).toContain('phn-bones')
      expect(html).not.toContain('pf-layout')
    }
  })
})
