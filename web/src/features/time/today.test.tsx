import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import type { PhoneNotice } from '../../phone/frame.js'
import { decideRequest } from './decide-request.js'
import { boardExample, fittingCard, mineExample, shortCard } from './example-data.js'
import { DeclineForm } from './request-actions.js'
import { RequestCalendarView, requestDays } from './request-calendar.js'
import { daysToTake, requestItems } from './today.js'
import { TodayRequest } from './today-request.js'

type Sent = { path: string; body: unknown }

function server(...answers: { status: number; body?: unknown }[]) {
  const sent: Sent[] = []
  const fetcher = vi.fn(async (path: string, init: RequestInit) => {
    sent.push({ path, body: JSON.parse(String(init.body)) })
    const answer = answers[sent.length - 1] ?? { status: 200 }
    return new Response(JSON.stringify(answer.body ?? {}), { status: answer.status })
  }) as unknown as typeof fetch
  const notices: PhoneNotice[] = []
  return { sent, notices, deps: { fetcher, notify: (notice: PhoneNotice) => notices.push(notice) } }
}

describe('the requests of the team in Hoje', () => {
  it('lists only what this leader decides, due on the first day away', () => {
    const items = requestItems({
      ...boardExample,
      pending: [fittingCard, shortCard, { ...fittingCard, id: 'other', canDecide: false }],
    })
    expect(items).toMatchObject([
      { title: 'Férias de Joana Prates', detail: '21 a 30/dez, 10 dias', due: '2026-12-21', warn: false },
      {
        title: 'Férias de Caetano Ribas',
        detail: '28/dez a 3/jan, time abaixo do mínimo',
        due: '2026-12-28',
        warn: true,
      },
    ])
  })

  it('takes a request out as soon as it is decided', () => {
    expect(requestItems(boardExample, new Set([fittingCard.id])).map(({ id }) => id)).toEqual([
      `time-off-${shortCard.id}`,
    ])
  })

  it('shows who asked, the days, the reason and the choices', () => {
    const html = renderToStaticMarkup(<TodayRequest card={shortCard} board={boardExample} />)
    expect(html).toContain('Caetano Ribas')
    expect(html).toContain('28/dez a 3/jan, 7 dias')
    expect(html).toContain('O mínimo é 3.')
    const labels = [...html.matchAll(/<button[^>]*>([^<]+)<\/button>/g)].map(([, label]) => label)
    expect(labels).toEqual(['Aprovar 4 a 10/jan', 'Como pediu', 'Recusar'])
  })
})

describe('the two weeks of a request', () => {
  it('starts on the first day away, with the person first and the suggested days last', () => {
    const days = requestDays(boardExample, shortCard)
    expect(days?.dates).toHaveLength(14)
    expect(days?.dates[0]?.date).toBe('2026-12-28')
    expect(
      days?.rows.map(({ label, bars }) => [label, bars.map(({ start, span, look }) => [start, span, look])]),
    ).toEqual([
      ['Caetano', [[0, 7, 'conf']]],
      ['Joana', [[0, 3, 'pend']]],
      ['4 a 10/jan', [[7, 7, 'pend']]],
    ])
  })

  it('asks for other days when the board ends before the two weeks', () => {
    expect(requestDays(boardExample, { ...fittingCard, startDate: '2027-01-04' })).toBeNull()
  })

  it('reads as one sentence', () => {
    const days = requestDays(boardExample, fittingCard)
    if (!days) throw new Error('the example covers these days')
    expect(renderToStaticMarkup(<RequestCalendarView days={days} />)).toContain(
      'aria-label="Calendário de 21/dez a 3/jan: Joana Prates, 21 a 30/dez; Caetano Ribas, 28/dez a 3/jan."',
    )
  })
})

describe('deciding from Hoje', () => {
  it('approves with time to undo, and undoes', async () => {
    const { sent, notices, deps } = server()
    await decideRequest(fittingCard, { type: 'approve' }, deps)
    expect(sent).toEqual([{ path: '/api/time/time-off/requests/request-1/approve', body: { undo: true } }])
    expect(notices).toMatchObject([
      { tone: 'ok', text: 'Você aprovou as férias de Joana.', action: { label: 'Desfazer' } },
    ])
    notices[0]?.action?.run()
    await vi.waitFor(() => expect(sent).toHaveLength(2))
    expect(sent[1]?.path).toBe('/api/time/time-off/requests/request-1/undo')
  })

  it('approves the suggested days when the leader picks them', async () => {
    const { sent, deps } = server()
    await decideRequest(shortCard, { type: 'approve', dates: shortCard.suggestion ?? undefined }, deps)
    expect(sent[0]?.body).toEqual({ startDate: '2027-01-04', endDate: '2027-01-10', undo: true })
  })

  it('declines with the reason, and leaves it out when it is blank', async () => {
    const { sent, notices, deps } = server()
    await decideRequest(
      { ...fittingCard, kind: 'day_off' },
      { type: 'decline', reason: ' Fechamento. ' },
      deps,
    )
    await decideRequest(fittingCard, { type: 'decline', reason: '  ' }, deps)
    expect(sent.map(({ body }) => body)).toEqual([{ reason: 'Fechamento.', undo: true }, { undo: true }])
    expect(notices.map(({ text }) => text)).toEqual([
      'Você recusou a folga de Joana.',
      'Você recusou as férias de Joana.',
    ])
  })

  it('offers to try again when the answer did not reach the server', async () => {
    const { sent, notices, deps } = server({ status: 500 })
    await decideRequest(fittingCard, { type: 'approve' }, deps)
    expect(notices).toMatchObject([
      { tone: 'risk', text: 'Não deu para salvar a decisão.', action: { label: 'Tentar de novo' } },
    ])
    notices[0]?.action?.run()
    await vi.waitFor(() => expect(notices).toHaveLength(2))
    expect(sent).toHaveLength(2)
    expect(notices[1]?.text).toBe('Você aprovou as férias de Joana.')
  })

  it('does not insist on a request that someone else decided', async () => {
    const { notices, deps } = server({ status: 409, body: { error: 'not_pending' } })
    await decideRequest(fittingCard, { type: 'approve' }, deps)
    expect(notices).toEqual([{ tone: 'risk', text: 'Este pedido não espera mais decisão.' }])
  })

  it('says when it is too late to undo', async () => {
    const { notices, deps } = server({ status: 200 }, { status: 409, body: { error: 'not_pending' } })
    await decideRequest(fittingCard, { type: 'approve' }, deps)
    notices[0]?.action?.run()
    await vi.waitFor(() => expect(notices).toHaveLength(2))
    expect(notices[1]).toEqual({ tone: 'idle', text: 'O tempo para desfazer acabou, e a decisão já vale.' })
  })

  it('says who reads the reason', () => {
    const html = renderToStaticMarkup(<DeclineForm name="Joana" onDecline={() => undefined} />)
    expect(html).toContain('Motivo (opcional)')
    expect(html).toContain('Joana lê este texto em Férias e folgas.')
    expect(html).toContain('maxLength="500"')
  })
})

describe('the balance beside the request for time off', () => {
  const period = {
    acquiredFrom: '2025-03-06',
    acquiredTo: '2026-03-05',
    entitledDays: 30,
    takenDays: 10,
    inProgress: false,
    estimated: false,
  }

  it('says how many days are left and until when, for the closest deadline', () => {
    const mine = {
      ...mineExample,
      periods: [
        { ...period, deadline: '2028-02-05', remainingDays: 30 },
        { ...period, deadline: '2027-02-05', remainingDays: 20 },
        { ...period, deadline: '2026-02-05', remainingDays: 5 },
      ],
    }
    expect(daysToTake(mine, '2026-12-16')).toBe('20 dias para tirar até 5/fev')
  })

  it('says nothing without days to take', () => {
    expect(daysToTake({ ...mineExample, periods: [] }, '2026-12-16')).toBeUndefined()
    const taken = { ...period, deadline: '2027-02-05', remainingDays: 0 }
    expect(daysToTake({ ...mineExample, periods: [taken] }, '2026-12-16')).toBeUndefined()
  })
})
