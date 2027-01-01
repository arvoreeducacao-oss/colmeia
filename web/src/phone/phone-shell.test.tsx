import { describe, expect, it, vi } from 'vitest'
import { features } from '../app/features.js'
import { renderSignedIn } from '../app/test-render.js'
import { fixtureSession } from '../session/fixture-session.js'
import type { Session } from '../session/session.js'
import { askEntriesOf } from './ask-sheet.js'
import { todayEntriesOf } from './today-provider.js'

vi.mock('./use-phone.js', () => ({ usePhone: () => true }))

const leader: Session = { ...fixtureSession, roles: ['employee'], leads: true }
const employee: Session = { ...fixtureSession, roles: ['employee'], leads: false }
const open = (path: string, session: Session = leader) => renderSignedIn(path, session, features)

describe('the phone frame', () => {
  it('opens on Hoje, with the date, the account and the bar', () => {
    const html = open('/')
    expect(html).toContain('data-place="today"')
    expect(html).toContain('<h1>Hoje</h1>')
    expect(html).toContain('aria-label="Conta de Marta"')
    expect(html).toContain('aria-label="Menu principal"')
    expect(html).toContain('aria-label="Pedir" aria-haspopup="dialog"')
    expect(html).not.toContain('class="app-top"')
  })

  it('shows the title once and the tabs of the destination', () => {
    const html = open('/me/time-off', { ...leader, usesTimeClock: true })
    expect(html).toContain('<h1>Férias e folgas</h1>')
    expect(html).toMatch(/aria-current="page"[^>]*href="\/me\/time-off"/)
    expect(html).toContain('href="/me/time-clock"')
  })

  it('opens Time without tabs and each area of the team as a page with a way back', () => {
    const html = open('/me/team')
    expect(html).toContain('data-place="root"')
    expect(html).toContain('<h1>Time</h1>')
    expect(html).not.toContain('class="phn-tabs"')
    for (const path of ['/me/team/time-off', '/me/leadership', '/me/team/reviews', '/me/team/climate']) {
      const area = open(path)
      expect(area).toContain('data-place="inner" data-bar="none"')
      expect(area).toContain('aria-label="Voltar"')
    }
  })

  it('opens an item without the bar and with a way back', () => {
    const html = open('/me/data')
    expect(html).toContain('data-place="inner" data-bar="none"')
    expect(html).toContain('aria-label="Voltar"')
    expect(html).toContain('<h1 class="phn-bar-title">Meus dados</h1>')
    expect(html).not.toContain('aria-label="Menu principal"')
  })

  it('has the account with every page that is not in the bar, and the way out', () => {
    const html = open('/me')
    for (const path of ['/me/data', '/me/reviews', '/me/feedback', '/me/tracks', '/me/referrals']) {
      expect(html).toContain(`href="${path}"`)
    }
    expect(html).toContain('Sair</span>')
    expect(html).not.toContain('Gente e DP')
  })

  it('keeps the people team in their own frame, one touch away from the account', () => {
    expect(open('/me', fixtureSession)).toContain('phn-people-ops" href="/decide"')
    const html = open('/decide', fixtureSession)
    expect(html).toContain('class="app-top"')
    expect(html).not.toContain('class="phn"')
  })
})

describe('what the phone reads', () => {
  it('reads nothing about a team for someone who leads nobody', () => {
    const sections = todayEntriesOf(features, employee).map(({ section }) => section)
    expect(sections).not.toContain('decide')
    expect(sections).not.toContain('people_ops')
    expect(askEntriesOf(features, employee).map(({ id }) => id)).not.toContain('opening')
  })

  it('reads the decisions of a leader first, and the work of the people team only for them', () => {
    expect(todayEntriesOf(features, leader).map(({ id }) => id)).toEqual([
      'team-requests',
      'reviews-to-sign',
      'probation',
      'self-review',
      'feedback',
      'people-requests',
      'tracks',
      'office',
    ])
    expect(todayEntriesOf(features, fixtureSession).at(-1)?.id).toBe('decide')
  })

  it('reads nothing for someone who is here just for training', () => {
    expect(todayEntriesOf(features, { ...leader, trainingOnly: true })).toEqual([])
  })

  it('offers what a person asks for in the same order to everyone', () => {
    expect(askEntriesOf(features, leader).map(({ id }) => id)).toEqual([
      'time-off',
      'room',
      'people-requests',
      'feedback',
      'referral',
      'policy',
      'opening',
    ])
  })
})
