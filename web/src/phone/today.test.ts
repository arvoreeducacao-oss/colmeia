import { describe, expect, it, vi } from 'vitest'
import type { TodayItem, TodayRead, TodaySection } from '../app/phone-entries.js'
import { arrangeToday, type SectionRead, summaryOf, topicOf } from './today.js'

const today = '2026-12-16'
const item = (id: string, due: string | null = null, lead = true): TodayItem => ({
  id,
  title: id,
  detail: '',
  to: `/${id}`,
  due,
  ...(lead ? { lead: { topic: 'pedido de férias', title: id, text: '', action: 'Abrir' } } : {}),
})
const ready = (section: TodaySection, ...items: TodayItem[]): SectionRead => ({
  section,
  read: { status: 'ready', items },
})
const read = (section: TodaySection, value: TodayRead): SectionRead => ({ section, read: value })
const idsOf = (items: readonly TodayItem[]) => items.map(({ id }) => id)

describe('the order of Hoje', () => {
  it('leads with the decision that is due first and groups the others by when they are due', () => {
    const day = arrangeToday(
      [
        ready('decide', item('later', '2027-01-20'), item('soon', '2026-12-18'), item('late', '2026-12-15')),
        ready('decide', item('today', today), item('someday')),
        ready('own', item('review', '2026-12-18')),
      ],
      today,
    )
    expect(day.lead?.item.id).toBe('late')
    expect(day.lead?.urgent).toBe(true)
    expect(day.groups.map(({ id, items }) => [id, idsOf(items)])).toEqual([
      ['today', ['today']],
      ['week', ['soon']],
      ['later', ['later', 'someday']],
      ['own', ['review']],
    ])
    expect(topicOf(day.lead as NonNullable<typeof day.lead>)).toBe('Mais urgente, pedido de férias')
    expect(summaryOf(day, true)).toEqual({ strong: '5 para decidir', rest: ', 2 para hoje.' })
  })

  it('leads with what is their own when nothing waits for a decision', () => {
    const day = arrangeToday(
      [ready('decide'), ready('own', item('row', null, false), item('review', '2026-12-18'))],
      today,
    )
    expect(day.lead).toMatchObject({ item: { id: 'review' }, deciding: false })
    expect(day.groups.map(({ id, items }) => [id, idsOf(items)])).toEqual([['own', ['row']]])
    expect(topicOf(day.lead as NonNullable<typeof day.lead>)).toBe('pedido de férias')
    expect(summaryOf(day, false)).toEqual({
      strong: '2 coisas esperam você',
      rest: ', 1 vence nesta semana.',
    })
  })

  it('greets who is arriving, unless a decision waits, and drops what the arrival already covers', () => {
    const arriving: SectionRead = {
      section: 'arrival',
      read: {
        status: 'ready',
        greeting: { text: 'Este é o seu ', strong: 'terceiro dia' },
        items: [
          { ...item('journey', null, false), covers: ['track-welcome'] },
          { ...item('video', null, false), section: 'to_see' },
          { ...item('meeting', null, false), section: 'agenda' },
        ],
      },
    }
    const own = ready('own', item('track-welcome', '2026-12-17'), item('review', '2026-12-18'), {
      ...item('checkin'),
      first: true,
    })
    const day = arrangeToday([ready('decide'), own, arriving], today)
    expect(day.lead?.item.id).toBe('checkin')
    expect(day.waiting).toBe(2)
    expect([day.toSee, day.agenda, day.arrival].map(idsOf)).toEqual([['video'], ['meeting'], ['journey']])
    expect(summaryOf(day, false)).toEqual({ before: 'Este é o seu ', strong: 'terceiro dia', rest: '.' })
    const deciding = arrangeToday([ready('decide', item('first')), own, arriving], today)
    expect(summaryOf(deciding, true).strong).toBe('1 para decidir')
  })

  it('says so when nothing waits', () => {
    const day = arrangeToday([ready('decide'), ready('own'), ready('office', item('desk'))], today)
    expect(day.lead).toBeNull()
    expect(day.groups).toEqual([])
    expect(idsOf(day.office)).toEqual(['desk'])
    expect(summaryOf(day, true)).toEqual({ rest: 'Nenhum pedido esperando você.' })
    expect(summaryOf(day, false)).toEqual({ rest: 'Nada espera você.' })
  })

  it('never counts the office or the work of the people team as waiting for the person', () => {
    const day = arrangeToday(
      [ready('own', item('review')), ready('office', item('desk')), ready('people_ops', item('decide'))],
      today,
    )
    expect(day.waiting).toBe(1)
  })
})

describe('a slow or broken part of Hoje', () => {
  const loading: TodayRead = { status: 'loading' }

  it('waits for the parts that decide the order, and not for the office', () => {
    expect(arrangeToday([read('own', loading), ready('office')], today).status).toBe('loading')
    expect(arrangeToday([ready('own'), read('office', loading)], today).status).toBe('ready')
  })

  it('stops waiting for one slow part when the patience is over', () => {
    const reads = [read('own', loading), ready('decide', item('request', today))]
    expect(arrangeToday(reads, today).status).toBe('loading')
    expect(arrangeToday(reads, today, false).status).toBe('ready')
    expect(arrangeToday([read('own', loading)], today, false).status).toBe('loading')
  })

  it('shows what opened, says a part failed and retries only the parts that failed', () => {
    const retry = vi.fn()
    const day = arrangeToday(
      [ready('own', item('review')), read('decide', { status: 'error', retry })],
      today,
    )
    expect(day).toMatchObject({ status: 'ready', failed: true, waiting: 1 })
    day.retry()
    expect(retry).toHaveBeenCalledOnce()
  })

  it('fails as a whole only when everything failed', () => {
    const failed: TodayRead = { status: 'error' }
    expect(arrangeToday([read('own', failed), read('decide', failed)], today).status).toBe('error')
  })
})
