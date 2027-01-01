import type { ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import { renderSignedIn } from '../../app/test-render.js'
import { fixtureSession } from '../../session/fixture-session.js'
import { SessionProvider } from '../../session/session-context.js'
import { feature } from './feature.js'
import type { MyReview, SelfReview } from './performance-api.js'
import { exampleMine, exampleSelfReviews } from './performance-example.js'
import { startingContent } from './performance-review.js'
import { ClosedReview, ReviewsView, sortReviews } from './phone-reviews.js'
import {
  ClosingPart,
  CriterionPart,
  ReadSelfReview,
  SelfOverview,
  SelfReviewForm,
} from './phone-self-review.js'

vi.mock('../../phone/use-phone.js', () => ({ usePhone: () => true }))

const show = (node: ReactNode, at = '/me/reviews') =>
  renderToStaticMarkup(
    <SessionProvider session={fixtureSession}>
      <MemoryRouter initialEntries={[at]}>{node}</MemoryRouter>
    </SessionProvider>,
  )
const self = () => exampleSelfReviews()[0] as SelfReview
const closed = () => exampleMine()[0] as MyReview
const signed = (): SelfReview => ({
  ...self(),
  status: 'signed',
  canEdit: false,
  signedAt: '2026-12-16T15:00:00.000Z',
})
const withoutRecord = (): SelfReview => {
  const review = self()
  const blank = { key: 'collaboration', level: null, text: '' }
  const swap = <T extends { key: string }>(criteria: T[], next: T) =>
    criteria.map((criterion) => (criterion.key === 'collaboration' ? next : criterion))
  if (!review.suggestion || !review.content) throw new Error('the example has a draft')
  return {
    ...review,
    suggestion: {
      ...review.suggestion,
      criteria: swap(review.suggestion.criteria, { ...blank, evidence: [] }),
    },
    content: { ...review.content, criteria: swap(review.content.criteria, blank) },
  }
}
const contentOf = (review: SelfReview) => startingContent(review.cycle.model, review)
const nothing = () => undefined
const settle = async () => undefined
const count = (html: string, text: string) => html.split(text).length - 1

describe('my reviews on the phone', () => {
  it('opens with the self review to sign, without anything written in it', () => {
    const html = show(<ReviewsView self={[self()]} closed={[closed()]} history />)
    expect(html).toContain('Assinar até 20 de dez')
    expect(html).toContain('O rascunho da IA já está pronto para você revisar.')
    expect(html).toContain(`href="/me/reviews/self/${self().id}"`)
    expect(html).toContain('Fechada em')
    expect(html).toContain(`href="/me/reviews/${closed().id}"`)
    expect(html).toContain('href="/me/reviews/history"')
    expect(html).not.toMatch(/Supera|contratos/)
  })

  it('does not promise a draft that the AI did not write', () => {
    const html = show(<ReviewsView self={[{ ...self(), suggestion: null }]} closed={[]} history={false} />)
    expect(html).toContain('Dê um nível a cada critério')
    expect(html).not.toContain('rascunho da IA')
    expect(html).not.toContain('Histórico de avaliações')
  })

  it('keeps the signed one in sight until the review of that cycle closes', () => {
    const html = show(<ReviewsView self={[signed()]} closed={[closed()]} history={false} />)
    expect(html).toContain('Assinada por você')
    expect(html).toContain('Você assinou em 16 de dez.')
    expect(html).not.toContain('Fazer a autoavaliação')
    const same = { ...closed(), cycle: { ...closed().cycle, id: signed().cycle.id } }
    expect(sortReviews([signed()], [same]).signed).toEqual([])
  })

  it('tells who did not sign that the cycle closed', () => {
    const missed = { ...self(), canEdit: false, cycle: { ...self().cycle, status: 'closed' as const } }
    const html = show(<ReviewsView self={[missed]} closed={[]} history={false} />)
    expect(html).toContain('O ciclo fechou antes da sua assinatura.')
    expect(html).not.toContain('Fazer a autoavaliação')
  })

  it('lists the other ones to sign below the first', () => {
    const later = { ...self(), id: 'later', cycle: { ...self().cycle, id: 'c-2', signBy: '2026-12-28' } }
    const html = show(<ReviewsView self={[later, self()]} closed={[]} history={false} />)
    expect(count(html, 'Fazer a autoavaliação')).toBe(1)
    expect(html.indexOf('Assinar até 20 de dez')).toBeLessThan(html.indexOf('Assinar até 28 de dez'))
    expect(html).toContain('href="/me/reviews/self/later"')
  })

  it('says what will show up when there is nothing', () => {
    expect(show(<ReviewsView self={[]} closed={[]} history={false} />)).toContain(
      'Nenhuma avaliação por aqui',
    )
    expect(show(<ReviewsView self={[]} closed={[]} history />)).not.toContain('Nenhuma avaliação por aqui')
  })
})

describe('the self review on the phone', () => {
  const overview = (review: SelfReview, unsaved = false) =>
    show(<SelfOverview review={review} content={contentOf(review)} unsaved={unsaved} onSign={settle} />)

  it('shows the four criteria at once and what is missing to sign', () => {
    const html = overview(withoutRecord())
    expect(html).toContain('3 de 4 com nível')
    expect(html).toContain('A IA não achou registro. O nível fica com você.')
    expect(count(html, '>Falta<')).toBe(1)
    expect(html).toContain('Falta o nível de 1 critério.')
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>Assinar</)
    expect(html).toContain('?part=collaboration"')
    expect(html).toContain('?part=closing-toDevelop"')
  })

  it('lets the person sign when every criterion has a level', () => {
    const html = overview(self())
    expect(html).toContain('4 de 4 com nível')
    expect(html).toContain('Depois de assinar, o texto não muda mais.')
    expect(html).not.toMatch(/<button[^>]*disabled=""[^>]*>Assinar</)
    expect(overview(self(), true)).toContain('O que você mudou ainda não foi salvo.')
  })

  it('does not repeat in each line that the AI found nothing', () => {
    const review = self()
    const bare = {
      criteria: review.cycle.model.criteria.map(({ key }) => ({ key, level: null, text: '', evidence: [] })),
      strongest: '',
      toDevelop: '',
    }
    const html = overview({ ...review, suggestion: bare, content: null })
    expect(html).toContain('A IA não achou conversas, feedbacks nem notas suas no período.')
    expect(html).not.toContain('O nível fica com você.')
    expect(overview({ ...review, suggestion: null, content: null })).not.toContain('A IA')
  })

  const part = (review: SelfReview, key: string) =>
    show(
      <CriterionPart
        review={review}
        content={contentOf(review)}
        criterionKey={key}
        aiField={(field) => field === `${key}:level`}
        onLevel={nothing}
        onText={nothing}
        onDone={nothing}
      />,
    )

  it('puts the level, the text and the records of a criterion on one screen', () => {
    const html = part(self(), 'result')
    expect(html).toContain('Entrega o que o cargo pede')
    expect(html).toMatch(/aria-checked="true"[^>]*data-value="above"/)
    expect(html).toContain('Nível sugerido pela IA')
    expect(html).not.toContain('Escrita pela IA')
    expect(html).toContain('De onde veio')
    expect(html).not.toContain('A IA não achou registro')
    expect(html).not.toMatch(/<button[^>]*disabled=""[^>]*>Pronto</)
  })

  it('asks for the level before it is done', () => {
    const html = part(withoutRecord(), 'collaboration')
    expect(html).toContain('A IA não achou registro deste critério no período')
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>Pronto</)
    expect(html).not.toContain('De onde veio')
    expect(part(self(), 'unknown')).toBe('')
  })

  it('writes what closes the review in its own screen', () => {
    const html = show(
      <ClosingPart
        closing="toDevelop"
        content={contentOf(self())}
        aiField={() => true}
        onText={nothing}
        onDone={nothing}
      />,
    )
    expect(html).toContain('Para desenvolver')
    expect(html).toContain('Negociar contrato de rede grande')
    expect(html).toContain('Escrita pela IA')
  })

  it('opens the part that is in the address', () => {
    const form = (at: string) => show(<SelfReviewForm review={self()} onStale={nothing} />, at)
    expect(form('/me/reviews/self/x?part=autonomy')).toContain('2 de 4')
    expect(form('/me/reviews/self/x?part=closing-strongest')).toContain('Para fechar')
    expect(form('/me/reviews/self/x?part=unknown')).toContain('4 de 4 com nível')
    expect(form('/me/reviews/self/x')).toContain('4 de 4 com nível')
  })

  it('reads the signed one without a field', () => {
    const html = show(<ReadSelfReview review={signed()} />)
    expect(html).toContain('Você assinou em 16 de dez.')
    expect(html).toContain('Supera')
    expect(html).not.toContain('<textarea')
    expect(html).not.toContain('>Assinar<')
  })
})

describe('a closed review on the phone', () => {
  it('shows each level next to what the person said of themself', () => {
    const own = { ...signed(), cycle: { ...signed().cycle, id: closed().cycle.id } }
    const html = show(<ClosedReview review={closed()} self={own} />)
    expect(html).toContain('1 de janeiro a 30 de junho de 2026. Fechada em')
    expect(html).toContain('Na sua autoavaliação: supera')
    expect(html).toContain('Ver a sua autoavaliação')
    expect(html).toContain('Ver de onde veio (2)')
  })

  it('leaves the comparison out when there was no self review', () => {
    for (const other of [undefined, self()]) {
      const html = show(<ClosedReview review={closed()} self={other} />)
      expect(html).not.toContain('autoavaliação')
      expect(html).toContain('Mais forte')
    }
  })

  it('opens every screen in the phone frame', () => {
    for (const path of ['/me/reviews', '/me/reviews/self/x', '/me/reviews/x']) {
      const html = renderSignedIn(path, fixtureSession, [feature])
      expect(html).toContain('data-place="inner"')
      expect(html).toContain('aria-busy="true"')
      expect(html).not.toContain('pf-mine')
    }
  })
})
