import { describe, expect, it } from 'vitest'
import { features } from '../app/features.js'
import { fixtureSession } from '../session/fixture-session.js'
import type { Session } from '../session/session.js'
import { buildNav, navItems } from '../shell/nav.js'
import { accountGroupsOf, barContent, destinationsOf, phoneMode, placeAt } from './destinations.js'

const everyRole: Session = { ...fixtureSession, roles: ['employee', 'people_team', 'payroll', 'admin'] }
const leader: Session = { ...fixtureSession, roles: ['employee'], leads: true }
const employee: Session = { ...fixtureSession, roles: ['employee'], leads: false }

const navOf = (session: Session) => buildNav(features, session)
const ids = (session: Session) => destinationsOf(navOf(session)).map(({ id }) => id)

describe('where everything lives on the phone', () => {
  it.each([
    ['someone with every role', everyRole],
    ['a leader', leader],
    ['an employee', employee],
  ])('keeps every page of the Eu menu within reach of %s', (_, session) => {
    const nav = navOf(session)
    const destinations = destinationsOf(nav)
    const inBar = destinations.flatMap((destination) => destination.items.map(({ slot }) => slot))
    const inAccount = accountGroupsOf(nav, destinations)
      .flat()
      .map(({ slot }) => slot)
    const reachable = [...inBar, ...inAccount]
    expect(reachable).toEqual(expect.arrayContaining(navItems(nav, 'me').map(({ slot }) => slot)))
    expect(new Set(reachable).size).toBe(reachable.length)
  })

  it('gives the last place of the bar to the team of a leader and to the tracks of everyone else', () => {
    expect(ids(leader)).toEqual(['today', 'time_off', 'office', 'team'])
    expect(ids(employee)).toEqual(['today', 'time_off', 'office', 'tracks'])
  })

  it('opens only the tracks to someone who is here just for training', () => {
    const training: Session = { ...employee, trainingOnly: true }
    const tracks = features.filter(({ id }) => id === 'learning')
    const nav = buildNav(tracks, training)
    expect(destinationsOf(nav, { trainingOnly: true }).map(({ id }) => id)).toEqual(['tracks'])
  })
})

describe('the native bar', () => {
  it('always sends the lit destination and the action', () => {
    for (const session of [leader, employee]) {
      const destinations = destinationsOf(navOf(session))
      for (const { id } of destinations) {
        const content = barContent(destinations, id, 0)
        expect(content.active).toBe(id)
        expect(content.items.map((item) => item.id)).toContain(id)
        expect(content.action).toMatchObject({ id: 'ask', label: 'Pedir' })
        for (const { icon } of [...content.items, content.action]) {
          expect(icon).toMatch(/^<svg [^>]*viewBox="0 0 24 24"[^>]*>.*currentColor.*<\/svg>$/)
        }
      }
    }
  })

  it('counts what waits only on Hoje, and only when something waits', () => {
    const destinations = destinationsOf(navOf(leader))
    expect(barContent(destinations, 'today', 3).items.map(({ badge }) => badge)).toEqual([
      3,
      undefined,
      undefined,
      undefined,
    ])
    expect(barContent(destinations, 'today', 0).items.every((item) => !('badge' in item))).toBe(true)
  })
})

describe('the place of an address', () => {
  const nav = navOf(leader)
  const destinations = destinationsOf(nav)
  const at = (pathname: string, search = '') => placeAt(nav, destinations, { pathname, search })

  it('is Hoje at the start and a tab at the pages of the bar', () => {
    expect(at('/')).toEqual({ kind: 'today' })
    expect(at('/me/time-off')).toMatchObject({ kind: 'root', destination: { id: 'time_off' } })
    expect(at('/me/team')).toMatchObject({ kind: 'root', destination: { id: 'team' } })
  })

  it('goes back to the account from the pages of the account and to the start from the account', () => {
    expect(at('/me')).toEqual({ kind: 'inner', parent: '/' })
    expect(at('/me/data')).toMatchObject({ kind: 'inner', parent: '/me', item: { slot: 'my_data' } })
    expect(at('/me/tracks')).toMatchObject({ kind: 'inner', parent: '/me', item: { slot: 'my_tracks' } })
  })

  it('goes back to Time from every area of the team', () => {
    const team = destinations.find(({ id }) => id === 'team')
    expect(team?.items.map(({ slot }) => slot)).toEqual([
      'my_team',
      'team_time_off',
      'team_leadership',
      'team_reviews',
      'team_development',
      'team_climate',
      'team_openings',
    ])
    for (const item of team?.items.slice(1) ?? []) {
      expect(at(item.to)).toEqual({ kind: 'inner', item, parent: '/me/team' })
    }
    expect(at('/me/team/change')).toEqual({ kind: 'inner', parent: '/me/team' })
    expect(at('/me/team/offboarding')).toEqual({ kind: 'inner', parent: '/me/team' })
  })

  it('goes back from an item to the page that lists it', () => {
    expect(at('/me/feedback/123')).toEqual({ kind: 'inner', parent: '/me/feedback' })
    expect(at('/me/tracks/security/lessons/email-link')).toEqual({ kind: 'inner', parent: '/me/tracks' })
    expect(at('/me/tracks', '?track=security')).toEqual({ kind: 'inner', parent: '/me/tracks' })
    expect(at('/me/policies', '?policy=travel')).toEqual({ kind: 'inner', parent: '/me/policies' })
    expect(at('/me/policies', '?asked=1')).toEqual({ kind: 'inner', parent: '/me/policies' })
    expect(at('/me/team/time-off', '?request=some-request')).toEqual({
      kind: 'inner',
      parent: '/me/team/time-off',
    })
    expect(at('/me/leadership', '?sources')).toEqual({ kind: 'inner', parent: '/me/leadership' })
    expect(at('/nowhere')).toEqual({ kind: 'inner', parent: '/' })
  })

  it('goes back from a part of an item to the item', () => {
    expect(at('/me/team/reviews/some-cycle', '?review=some-review')).toEqual({
      kind: 'inner',
      parent: '/me/team/reviews/some-cycle',
    })
    expect(at('/me/team/reviews/some-cycle')).toEqual({ kind: 'inner', parent: '/me/team/reviews' })
    expect(at('/me/reviews/self/some-review', '?part=result')).toEqual({
      kind: 'inner',
      parent: '/me/reviews/self/some-review',
    })
  })
})

describe('the side of an address', () => {
  const nav = navOf(everyRole)

  it('opens the channel of who receives reports in the phone frame, back to the account', () => {
    const receives = navOf({ ...everyRole, roles: [...everyRole.roles, 'listening_recipient'] })
    const destinations = destinationsOf(receives)
    const at = (pathname: string, search = '') => placeAt(receives, destinations, { pathname, search })
    for (const pathname of ['/listening', '/listening/reports/some-report', '/listening/recovery']) {
      expect(phoneMode(receives, pathname, 'people_ops')).toBe('me')
    }
    expect(at('/listening')).toMatchObject({ kind: 'inner', parent: '/me' })
    expect(at('/listening', '?recover')).toMatchObject({ kind: 'inner', parent: '/listening' })
    expect(at('/listening/reports/some-report')).toMatchObject({ kind: 'inner', parent: '/listening' })
  })

  it('keeps the pages of the people team in their own frame', () => {
    expect(phoneMode(nav, '/decide', 'me')).toBe('people_ops')
    expect(phoneMode(nav, '/time-off', 'me')).toBe('people_ops')
  })

  it('opens the start, the account and every page of the person in the phone frame', () => {
    for (const pathname of ['/', '/me', '/me/time-off', '/me/tracks/security/lessons/email-link']) {
      expect(phoneMode(nav, pathname, 'people_ops')).toBe('me')
    }
  })

  it('keeps the side the person was on at an address that no menu lists', () => {
    expect(phoneMode(nav, '/nowhere', 'people_ops')).toBe('people_ops')
    expect(phoneMode(nav, '/nowhere', 'me')).toBe('me')
  })
})
