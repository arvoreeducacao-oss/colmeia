import type { ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { describe, expect, it } from 'vitest'
import type { Board, MyTimeOff, TimeOffRequest } from './api.js'
import { checkAsk } from './asking.js'
import { firstVacationOn, type Period } from './balance.js'
import { boardExample, emptyBoardExample, fittingCard, mineExample } from './example-data.js'
import { AskSummary, failureText, nextRange, openingMonth, PhoneAskForm } from './phone-ask.js'
import { BalanceCard } from './phone-balance.js'
import { requestFacts } from './phone-request.js'
import { LedTeam, TeamSection } from './phone-team.js'
import { TeamCalendarView } from './phone-team-calendar.js'
import { OwnRequests, PhoneTimeOffBones } from './phone-time-off.js'
import { type CalendarRow, namePlace } from './request-calendar.js'
import { firstAndLast, teamRows, weekStart } from './team-window.js'

const today = '2026-12-16'
const nothing = () => undefined
const inRouter = (node: ReactNode) => renderToStaticMarkup(<MemoryRouter>{node}</MemoryRouter>)
const [pending, declined, dayOff] = mineExample.requests as [TimeOffRequest, TimeOffRequest, TimeOffRequest]

describe('the balance on the phone', () => {
  const show = (mine: MyTimeOff) =>
    renderToStaticMarkup(<BalanceCard mine={mine} today={today} onAsk={nothing} />)

  it('leads with the days to take, one tick for each day and one main action', () => {
    const html = show(mineExample)
    expect(html).toContain('<b>20 dias</b>')
    expect(html).toContain('para tirar até 5/mar')
    expect(html).toContain('aria-label="Período de 30 dias, 10 já usados e 20 para tirar"')
    expect(html.match(/class="is-used"/g)).toHaveLength(10)
    expect(html).toContain('em aquisição até 5/mar')
    expect(html.match(/e-btn-primary/g)).toHaveLength(1)
  })

  it('warns about an overdue period and marks an estimated one', () => {
    const [period] = mineExample.periods as [Period]
    const overdue = show({ ...mineExample, periods: [{ ...period, deadline: '2026-12-01' }] })
    expect(overdue).toContain('o prazo para tirar venceu em 01/12/2026')
    expect(overdue).toContain('e-dot risk')
    expect(show({ ...mineExample, periods: [{ ...period, estimated: true }] })).toContain('estimado')
  })

  it('tells who is in the first year when the first vacation opens, and still lets them ask', () => {
    const first = (periods: Period[]) =>
      renderToStaticMarkup(
        <BalanceCard
          mine={{ ...mineExample, periods }}
          today={today}
          startDate="2026-12-14"
          onAsk={nothing}
        />,
      )
    const [period] = mineExample.periods as [Period]
    const opens = 'As primeiras férias liberam em 14 de dezembro de 2027.'
    expect(first([])).toContain('<b>0 dias</b><span>para tirar agora</span>')
    expect(first([])).toContain(opens)
    expect(first([])).toContain('Pedir férias ou folga')
    const acquiring = first([
      {
        ...period,
        acquiredFrom: '2026-12-14',
        acquiredTo: '2027-12-13',
        inProgress: true,
        takenDays: 0,
        remainingDays: 30,
      },
    ])
    expect(acquiring).toContain('<b>30 dias</b>')
    expect(acquiring).toContain(opens)
    expect(acquiring).not.toContain('tq-ticks')
    expect(firstVacationOn('2025-12-16', today)).toBeNull()
    expect(firstVacationOn('2027-01-04', today)).toBeNull()
  })

  it('still lets a person without a balance ask', () => {
    const html = show({ ...mineExample, periods: [] })
    expect(html).toContain('Sem saldo de férias a vencer.')
    expect(html).toContain('Pedir férias ou folga')
    expect(html).not.toContain('Como o saldo é contado')
  })
})

describe('my requests on the phone', () => {
  it('shows the dates and the status, and the older ones only when asked', () => {
    const html = renderToStaticMarkup(<OwnRequests mine={mineExample} onOpen={nothing} />)
    expect(html).toContain('11 a 22/jan, 12 dias')
    expect(html).toContain('esperando aprovação')
    expect(html).not.toContain('Ver todos os pedidos')
    const many = Array.from({ length: 6 }, (_, index) => ({ ...dayOff, id: `day-${index}` }))
    const long = renderToStaticMarkup(
      <OwnRequests mine={{ ...mineExample, requests: many }} onOpen={nothing} />,
    )
    expect(long.match(/20\/nov/g)).toHaveLength(4)
    expect(long).toContain('Ver todos os pedidos')
  })

  it('says so when there is none', () => {
    const html = renderToStaticMarkup(
      <OwnRequests mine={{ ...mineExample, requests: [] }} onOpen={nothing} />,
    )
    expect(html).toContain('Nenhum pedido ainda.')
  })

  it('tells who decides, who decided and why it was declined', () => {
    const terms = (request: TimeOffRequest, leader?: string) =>
      requestFacts(request, leader).map(({ term }) => term)
    const factOf = (request: TimeOffRequest, term: string, leader?: string) =>
      requestFacts(request, leader).find((fact) => fact.term === term)?.value
    expect(factOf(pending, 'Quem decide', 'Teresa Vasconcelos')).toBe('Teresa Vasconcelos, sua liderança')
    expect(factOf(pending, 'Quem decide')).toBe('Sua liderança')
    expect(factOf(declined, 'Quem decidiu')).toBe('Rita Sales')
    expect(factOf(declined, 'Motivo')).toBe(
      'O time já tem duas pessoas fora nesses dias. Consegue em janeiro?',
    )
    expect(terms(pending)).not.toContain('Motivo')
    expect(terms(dayOff)).toEqual(['Dia', 'Situação', 'Quem decidiu', 'Pedido em'])
  })

  it('keeps the dates that were asked when others were approved', () => {
    const moved = { ...pending, status: 'approved' as const, startDate: '2027-01-18', endDate: '2027-01-29' }
    const facts = requestFacts(moved, undefined)
    expect(facts[0]).toMatchObject({ term: 'Período', value: '18 a 29 de janeiro, 12 dias' })
    expect(facts[1]).toMatchObject({ term: 'Você pediu', value: '11 a 22 de janeiro' })
  })
})

describe('asking on the phone', () => {
  const summary = (kind: 'vacation' | 'day_off', start: string | null, end: string | null) => {
    const last = end ?? (kind === 'day_off' ? start : null)
    const check =
      start && last ? checkAsk(kind, { startDate: start, endDate: last }, mineExample, today) : undefined
    return renderToStaticMarkup(
      <AskSummary kind={kind} range={{ start, end }} check={check} noticeDays={15} />,
    )
  }

  it('guides from the first day to the last one', () => {
    expect(summary('vacation', null, null)).toContain('Toque no primeiro e no último dia.')
    expect(summary('vacation', '2027-02-01', null)).toBe(
      'Começa em 1 de fevereiro. Agora toque no último dia.',
    )
    expect(summary('vacation', '2027-02-01', '2027-02-08')).toBe(
      '<b>1 a 8 de fevereiro, 8 dias.</b> Com os seus outros pedidos, sobram 30 dias de saldo.',
    )
    expect(summary('day_off', '2027-02-05', null)).toBe('<b>Sexta-feira, 5 de fevereiro.</b> 1 dia de folga.')
  })

  it('says the problem beside the dates', () => {
    expect(summary('vacation', '2027-02-01', '2027-02-02')).toContain(
      '<span class="tq-problem">Férias precisam ter pelo menos 5 dias.</span>',
    )
  })

  it('starts over after a full range and opens on a month with days to pick', () => {
    const open = { start: '2027-02-08', end: null }
    expect(nextRange(open, '2027-02-19')).toEqual({ start: '2027-02-08', end: '2027-02-19' })
    expect(nextRange({ ...open, end: '2027-02-19' }, '2027-03-01')).toEqual({
      start: '2027-03-01',
      end: null,
    })
    expect(openingMonth('2026-12-31')).toBe('2027-01-01')
    expect(openingMonth('2027-01-10')).toBe('2027-01-10')
  })

  it('asks about selling days and the advance only for vacation', () => {
    const show = (initialKind: 'vacation' | 'day_off') =>
      renderToStaticMarkup(
        <PhoneAskForm mine={mineExample} today={today} initialKind={initialKind} onSent={nothing} />,
      )
    expect(show('vacation')).toContain('Vai vender dias de férias?')
    expect(show('day_off')).not.toContain('Vai vender dias de férias?')
    expect(show('vacation')).toMatch(/<button[^>]*disabled=""[^>]*>Enviar pedido/)
  })

  it('tells a lost connection from a refusal', () => {
    expect(failureText('unreachable', false)).toBe(
      'Sem internet. O pedido continua aqui até a conexão voltar.',
    )
    expect(failureText('unreachable', true)).toBe('Não deu para enviar o pedido. Tente de novo.')
  })
})

describe('the team on the phone', () => {
  const show = (board: Board, leads: boolean) =>
    inRouter(
      <TeamSection
        board={{ status: 'ready', data: board }}
        today={today}
        leads={leads}
        ownId="example"
        onRetry={nothing}
      />,
    )

  it('takes who leads to the requests that wait, and everyone else to the calendar', () => {
    const led = show(boardExample, true)
    expect(led).toContain('2 pedidos para decidir')
    expect(led).toContain('Joana Prates e Caetano Ribas')
    expect(led).toContain('href="/me/team/time-off"')
    const member = show(boardExample, false)
    expect(member).toContain('href="/me/time-off/calendar"')
    expect(member).not.toContain('para decidir')
    expect(member).not.toContain('/me/team/')
  })

  it('leaves out what was just decided', () => {
    const html = inRouter(<LedTeam board={boardExample} decided={new Set([fittingCard.id])} />)
    expect(html).toContain('1 pedido para decidir')
    expect(html).not.toContain('Joana Prates')
  })

  it('says when nobody is away and when the team did not load', () => {
    expect(show(emptyBoardExample, false)).toContain('Ninguém do seu time está fora nestas duas semanas.')
    const failed = inRouter(
      <TeamSection
        board={{ status: 'error', error: new Error('down') }}
        today={today}
        leads={false}
        ownId="example"
        onRetry={nothing}
      />,
    )
    expect(failed).toContain('Não conseguimos carregar as férias do time.')
    expect(failed).toContain('Tentar de novo')
  })

  it('shows blocks of two weeks, with the holidays', () => {
    const html = renderToStaticMarkup(<TeamCalendarView board={boardExample} today={today} ownId="example" />)
    expect(html).toContain('14 a 27 de dezembro')
    expect(html).toContain('28 de dezembro a 10 de janeiro')
    expect(html).toContain('25 de dezembro')
    expect(html).toContain('sexta-feira')
  })

  it('starts the week on Monday and shortens long names', () => {
    expect(weekStart('2026-12-16')).toBe('2026-12-14')
    expect(weekStart('2026-12-20')).toBe('2026-12-14')
    expect(firstAndLast('Ana Clara de Souza Lima')).toBe('Ana Lima')
    expect(firstAndLast('Lia Fontes')).toBe('Lia Fontes')
  })

  it('calls the own row Você and says when someone comes back only if it fits', () => {
    const dates = boardExample.dates.slice(0, 14)
    const longer: Board = {
      ...boardExample,
      people: boardExample.people.map((person) => ({
        ...person,
        items: person.items.map((item) =>
          item.id === 'approved-1' ? { ...item, endDate: '2026-12-20' } : item,
        ),
      })),
    }
    const labels = (ownId?: string) =>
      teamRows(longer, dates, { ownId, sayEnd: true }).map(({ label }) => label)
    expect(labels('person-4')).toEqual(['Você, até 20/dez', 'Joana Prates'])
    expect(labels()).toEqual(['Davi Serrano', 'Joana Prates'])
  })

  it('puts the name beside a bar that is too short for it', () => {
    const rowAt = (start: number, span: number): CalendarRow => ({
      id: 'one',
      label: 'Joana Prates',
      spoken: 'Joana Prates',
      bars: [{ id: 'bar', start, span, look: 'pend', when: '' }],
    })
    const placeAt = (start: number, span: number) => {
      const row = rowAt(start, span)
      return namePlace(row, row.bars[0] as CalendarRow['bars'][number], 14)
    }
    expect(placeAt(0, 7)).toBe('inside')
    expect(placeAt(0, 2)).toEqual({ side: 'after', column: '3 / -1' })
    expect(placeAt(12, 2)).toEqual({ side: 'before', column: '1 / 13' })
  })
})

describe('opening Férias', () => {
  it('names what is loading for a screen reader', () => {
    const html = renderToStaticMarkup(<PhoneTimeOffBones />)
    expect(html).toContain('aria-busy="true"')
    expect(html).toContain('Abrindo Férias')
  })
})
