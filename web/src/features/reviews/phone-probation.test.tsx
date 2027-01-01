import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { examplePeopleIds } from '../../../../src/org/fixtures.js'
import { features } from '../../app/features.js'
import { renderSignedIn } from '../../app/test-render.js'
import { fixtureSession } from '../../session/fixture-session.js'
import { TrialView } from './phone-probation.js'
import type { ProbationDetail } from './probation-api.js'
import { probationExamples } from './probation-example.js'

vi.mock('../../phone/use-phone.js', () => ({ usePhone: () => true }))

const { diego, pedro } = probationExamples
const nothing = () => undefined

const view = (detail: ProbationDetail) =>
  renderToStaticMarkup(
    <MemoryRouter>
      <TrialView detail={detail} onSaved={nothing} />
    </MemoryRouter>,
  )

beforeEach(() => {
  vi.useFakeTimers({ now: new Date('2026-12-16T15:00:00Z'), toFake: ['Date'] })
})
afterEach(() => {
  vi.useRealTimers()
})

describe('the decision of an experience on the phone', () => {
  it('reads from the summary to the decision, with the two choices at the foot', () => {
    const html = view(diego)
    const order = [
      'Diego Farias</p>',
      'SDR, dia 82 de 90',
      '45 dias',
      'Resumo da IA',
      'Por que é risco',
      'Sugestão',
      'Como entrou e como está',
      'O que disseram no Slack',
      'Desde a entrada',
      'Na seleção</h2>',
      'Nota da decisão',
      'Cancelar o acompanhamento',
      'Decida até 24 de dez',
      'Efetivar',
      'Encerrar a experiência',
    ].map((piece) => html.indexOf(piece))
    expect(order).not.toContain(-1)
    expect(order).toEqual(order.toSorted((one, other) => one - other))
  })

  it('keeps what each one answered out of the page until someone opens it', () => {
    const html = view(diego)
    expect(html).toContain('Respondeu em 14 de dez')
    expect(html).not.toContain('Não entendi como a meta de ligações é contada.')
    expect(html).not.toContain('O ritmo caiu nas últimas semanas.')
  })

  it('compares today with the selection in words, with the signal beside the topic', () => {
    const html = view(diego)
    expect(html).toContain('<span>Hoje: 31 ligações por dia, meta de 45</span>')
    expect(html).toContain('<span>Na seleção: 8,2 na ligação simulada; contornou preço bem</span>')
    expect(html).toContain('Risco')
  })

  it('offers to go on before the last milestone', () => {
    const [first] = diego.checkpoints
    if (!first) throw new Error('the example has a first milestone')
    const html = view({
      ...diego,
      current: { day: 45, dueOn: '2026-12-10', status: 'ready', held: false },
      checkpoints: [
        { ...first, status: 'ready', decision: null, decidedBy: null, decidedAt: null, dueOn: '2026-12-10' },
        ...diego.checkpoints.slice(1).map((checkpoint) => ({ ...checkpoint, status: 'scheduled' as const })),
      ],
    })
    expect(html).toContain('Seguir na experiência')
    expect(html).not.toContain('>Efetivar<')
    expect(html).toContain('O prazo venceu em 10 de dez')
  })

  it('shows the decision and who took it, with no way to decide again, once it is over', () => {
    const html = view(pedro)
    expect(html).not.toContain('phn-send')
    expect(html).not.toContain('Nota da decisão')
    expect(html).toContain('Efetivada')
  })

  it('leaves the choices out for who only reads', () => {
    const html = view({ ...diego, canDecide: false, canCancel: false })
    expect(html).not.toContain('phn-send')
    expect(html).not.toContain('Cancelar o acompanhamento')
    expect(html).toContain('Resumo da IA')
  })

  it('opens with the shape of the page', () => {
    const html = renderSignedIn(
      `/me/team/people/${examplePeopleIds.diego}/probation`,
      { ...fixtureSession, roles: ['employee'] },
      features,
    )
    expect(html).toContain('Carregando')
    expect(html).toContain('mbr-bone-tabs')
  })
})
