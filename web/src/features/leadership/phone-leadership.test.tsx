import type { ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { features } from '../../app/features.js'
import { renderSignedIn } from '../../app/test-render.js'
import { fixtureSession } from '../../session/fixture-session.js'
import type { LeaderView } from './api.js'
import { leaderExample } from './example-data.js'
import { contactDetail, PhoneLeaderBody, rubricLine } from './phone-leadership.js'

vi.mock('../../phone/use-phone.js', () => ({ usePhone: () => true }))

const now = new Date('2026-12-16T15:00:00Z')

beforeEach(() => {
  vi.useFakeTimers({ now, toFake: ['Date'] })
})

afterEach(() => {
  vi.useRealTimers()
})

const me = fixtureSession.person.id
const example = () => leaderExample(me, '15d', me)
const show = (node: ReactNode) => renderToStaticMarkup(<MemoryRouter>{node}</MemoryRouter>)
const words = (html: string) => html.replace(/<[^>]+>/g, '|').replace(/\|+/g, '|')
const body = (view: LeaderView = example()) => show(<PhoneLeaderBody view={view} now={now} />)

describe('the one-on-ones and feedback of a leader on the phone', () => {
  it('shows the four numbers of the period, each with what it counts', () => {
    const text = words(body())
    expect(text).toContain('conversaram com você em 15 dias')
    expect(text).toContain('nota média do 1:1 na régua')
    expect(text).toContain('feedbacks com exemplo concreto')
    expect(text).toContain('pessoas passaram do prazo sem conversa')
    expect(body()).toContain('aria-label="O que cada número conta"')
  })

  it('says there is no score instead of showing a zero', () => {
    const view = example()
    const text = words(body({ ...view, summary: { ...view.summary, score: null, previousScore: null } }))
    expect(text).toContain('|sem nota|')
  })

  it('shows the next one-on-ones first and keeps the rest one tap away', () => {
    const html = body()
    expect(html.indexOf('Próximas')).toBeLessThan(html.indexOf('Histórico'))
    expect(html).toContain('aria-expanded="false"')
    expect(html).toMatch(/Ver as \d+/)
  })

  it('opens each meeting on its own page and never prints what was said', () => {
    const view = example()
    const html = body(view)
    for (const { id } of view.content?.meetings ?? [])
      expect(html).toContain(`href="/me/conversations/${id}"`)
    expect(html).toContain('fica só com quem estava na conversa')
  })

  it('leaves the meetings out when the server does not send them', () => {
    const html = body({ ...example(), content: null, calendar: null })
    expect(html).not.toContain('Reuniões na régua')
    expect(html).not.toContain('Próximas')
    expect(html).not.toContain('/me/conversations/')
  })

  it('says that the days of the alert are those of the longest wait, with the help beside', () => {
    const view = example()
    const html = body({
      ...view,
      summary: { ...view.summary, alerts: [{ kind: 'no_conversation', people: 2, days: 30 }] },
    })
    expect(words(html)).toContain('|2 sem conversa, há até 30 dias|')
    expect(html).toContain('class="phn-help" aria-label="Alertas"')
  })

  it('says how many points of the rubric were met', () => {
    expect(rubricLine([])).toBeNull()
    expect(rubricLine([{ met: true }])).toBe('1 de 1 ponto da régua')
    expect(rubricLine([{ met: true }, { met: false }, { met: true }])).toBe('2 de 3 pontos da régua')
  })

  it('tells who is past the deadline by the days without a talk', () => {
    const [contact] = example().summary.contacts
    if (!contact) throw new Error('the example has a contact')
    expect(contactDetail({ ...contact, late: true, daysWithout: 31 }, now)).toContain('31 dias')
    expect(contactDetail({ ...contact, late: true, daysWithout: 31 }, now)).toContain('sem conversa')
    expect(contactDetail({ ...contact, late: false, lastAt: '2026-12-15T17:00:00.000Z' }, now)).toMatch(
      /, ontem$/,
    )
  })

  it('opens the page and the sources of the team in the phone frame', () => {
    for (const path of ['/me/leadership', '/me/leadership?sources']) {
      const html = renderSignedIn(path, fixtureSession, features)
      expect(html).toContain('data-place="inner"')
      expect(html).toContain('phn-bones')
    }
  })
})
