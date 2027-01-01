import type { ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { describe, expect, it } from 'vitest'
import type { Board, PendingCard } from './api.js'
import { boardExample, emptyBoardExample, fittingCard, shortCard } from './example-data.js'
import {
  balanceLine,
  LedTimeOffView,
  requestCheck,
  requestLine,
  TeamRequestView,
} from './phone-led-time-off.js'
import { shortSpans } from './phone-team-calendar.js'
import { teamRequestRoute } from './team-routes.js'
import type { BoardView } from './time-off-board.js'

const today = '2026-12-16'
const nothing = () => undefined
const inRouter = (node: ReactNode) => renderToStaticMarkup(<MemoryRouter>{node}</MemoryRouter>)
const list = (board: Board, view: BoardView = 'calendar') =>
  inRouter(<LedTimeOffView board={board} today={today} ownId="example" view={view} onView={nothing} />)
const detail = (card: PendingCard, board: Board = boardExample) =>
  inRouter(<TeamRequestView card={card} board={board} today={today} onDecided={nothing} />)
const actions = (html: string) =>
  [...html.matchAll(/<button[^>]*>([^<]+)<\/button>/g)].map(([, label]) => label)

describe('the time off of the team on the phone', () => {
  it('opens each request from one line that says if it fits', () => {
    const html = list(boardExample)
    expect(html).toContain('2 pedidos e 1 férias vencendo')
    expect(html).toContain(`href="${teamRequestRoute(fittingCard.id)}"`)
    expect(html).toContain('21 a 30/dez, cabe')
    expect(html).toContain('28/dez a 3/jan, abaixo do mínimo')
    expect(html).not.toContain('Aprovar')
  })

  it('says what stands in the way of each request', () => {
    const rules = { ...fittingCard, cltIssues: ['short_notice'] } as unknown as PendingCard
    const nobody = { ...fittingCard, check: { ...fittingCard.check, lowestPresent: 0 } }
    const unknown = { ...fittingCard, check: { ...fittingCard.check, lowestPresent: null } }
    expect(requestCheck(rules)).toEqual({ tone: 'warn', label: 'fora da regra de datas' })
    expect(requestCheck(nobody)).toEqual({ tone: 'info', label: 'ninguém do time fica' })
    expect(requestLine(unknown)).toBe('21 a 30/dez')
    expect(requestLine({ ...shortCard, kind: 'day_off' })).toBe('Folga, 28/dez a 3/jan, abaixo do mínimo')
  })

  it('shows the calendar with the days below the minimum under it', () => {
    const html = list(boardExample)
    expect(html).toContain('O que cada barra quer dizer')
    expect(html).toContain('28 a 30/dez, 2 no trabalho, abaixo do mínimo')
    expect(html).not.toContain('Vencem em 90 dias')
    expect(shortSpans(boardExample, boardExample.dates)).toEqual([
      { from: '2026-12-28', to: '2026-12-30', present: 2 },
    ])
    expect(shortSpans(emptyBoardExample, emptyBoardExample.dates)).toEqual([])
  })

  it('lists the balances by deadline, with the days already booked', () => {
    const html = list({ ...boardExample, balancesDue: boardExample.balancesDue.toReversed() }, 'balances')
    expect(html).toContain('Vencem em 90 dias')
    expect(html.indexOf('Lia Fontes')).toBeLessThan(html.indexOf('Davi Serrano'))
    expect(html).toContain('30 dias até 15/fev')
    expect(html).toContain('12/jan a 10/fev')
    expect(html).toContain('ainda sem data')
    expect(html).not.toContain('tq-weeks')
  })

  it('marks an estimated balance and one past its deadline', () => {
    const [balance] = boardExample.balancesDue as [Board['balancesDue'][number]]
    expect(balanceLine({ ...balance, estimated: true }, today)).toBe('30 dias (estimado) até 15/fev')
    expect(balanceLine({ ...balance, deadline: '2026-12-01' }, today)).toBe(
      '30 dias, o prazo venceu em 01/12/2026',
    )
  })

  it('stays calm when nothing waits', () => {
    expect(list(emptyBoardExample)).not.toContain('Pedidos do time')
    expect(list(emptyBoardExample, 'balances')).toContain('Nenhum saldo vence nos próximos 90 dias.')
  })
})

describe('a request of the team on the phone', () => {
  it('shows the days, who is away and the choices', () => {
    const html = detail(shortCard)
    expect(html).toContain('28 de dezembro a 3 de janeiro, 7 dias')
    expect(html).toContain('Quem está fora')
    expect(html).toContain('O mínimo é 3.')
    expect(actions(html)).toEqual(['Aprovar 4 a 10/jan', 'Como pediu', 'Recusar'])
  })

  it('shows the balance only when it is about to run out', () => {
    const [balance] = boardExample.balancesDue as [Board['balancesDue'][number]]
    const due = { ...balance, personId: fittingCard.personId }
    expect(detail(fittingCard)).not.toContain('Saldo')
    expect(detail(fittingCard, { ...boardExample, balancesDue: [due] })).toContain('30 dias até 15/fev')
  })

  it('offers no choice to someone who does not decide', () => {
    expect(actions(detail({ ...fittingCard, canDecide: false }))).toEqual([])
  })
})
