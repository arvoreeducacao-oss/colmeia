import type { ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import { exampleOrg, examplePeopleIds } from '../../../../src/org/fixtures.js'
import { buildMyTeam, type MyTeam, type TeamMember } from '../../../../src/profile/team.js'
import { features } from '../../app/features.js'
import { renderSignedIn } from '../../app/test-render.js'
import { destinationsOf } from '../../phone/destinations.js'
import { fixtureSession } from '../../session/fixture-session.js'
import type { Session } from '../../session/session.js'
import { buildNav } from '../../shell/nav.js'
import type { Contact } from '../leadership/api.js'
import { openPromotionsExample } from '../promotions/example-data.js'
import { ProposeForm } from '../promotions/propose-dialog.js'
import type { Board } from '../time/api.js'
import { boardExample } from '../time/example-data.js'
import { PhoneOffboardingForm } from './phone-offboarding.js'
import { Areas, Changes, MemberRows, TeamView } from './phone-team.js'
import { memberLine, presentMembers, whoIsOut } from './phone-team-state.js'
import type { MemberActions } from './team-actions.js'

vi.mock('../../phone/use-phone.js', () => ({ usePhone: () => true }))

const today = '2026-12-16'
const leader: Session = { ...fixtureSession, roles: ['employee'], leads: true }
const id = (key: string) => examplePeopleIds[key] as string
const teamOf = (key: string) => buildMyTeam({ ...exampleOrg, viewerId: id(key), today })
const show = (node: ReactNode) => renderToStaticMarkup(<MemoryRouter>{node}</MemoryRouter>)
const nothing = () => undefined

const areas = destinationsOf(buildNav(features, leader))
  .find(({ id: destination }) => destination === 'team')
  ?.items.slice(1)

const member = (overrides: Partial<TeamMember> = {}): TeamMember => ({
  id: id('caetano'),
  name: 'Caetano Ribas',
  preferredName: null,
  positionTitle: 'Analista de Gente',
  teamName: 'Gente e DP',
  status: 'active',
  startDate: '2024-09-02',
  group: 'active',
  reportsCount: 0,
  ...overrides,
})

const contact = (overrides: Partial<Contact> = {}): Contact => ({
  person: { id: id('caetano'), name: 'Caetano Ribas', preferredName: null },
  lastAt: null,
  channel: null,
  kind: null,
  daysWithout: null,
  late: false,
  inPeriod: false,
  weeks: [0, 1, 0, 1, 1, 0, 2, 0, 1, 0, 1, 1],
  ...overrides,
})

const quietBoard: Board = { ...boardExample, pending: [], people: [] }

const awayBoard = (
  kind: 'vacation' | 'day_off' | 'leave',
  startDate: string,
  endDate: string,
  status: 'approved' | 'pending' = 'approved',
): Board => ({
  ...quietBoard,
  people: [
    {
      id: id('caetano'),
      name: 'Caetano Ribas',
      teamId: 'team-1',
      items: [{ id: 'away', kind, status, startDate, endDate, days: 1, belowMinimum: false }],
    },
  ],
})

const lineOf = (
  {
    actions,
    board = quietBoard,
    contact: last,
  }: { actions?: Partial<MemberActions>; board?: Board | null; contact?: Contact } = {},
  who: TeamMember = member(),
) =>
  memberLine(who, {
    actions: actions && { timeOff: 0, review: null, probation: null, ...actions },
    board,
    contact: last,
    today,
  })

describe('the line of each person of the team', () => {
  it('leads with what waits for the leader and counts the rest', () => {
    expect(lineOf({ board: boardExample })).toEqual({ status: 'warn', text: 'Pedido de férias' })
    expect(
      lineOf({
        board: boardExample,
        actions: {
          review: { cycleId: 'cycle', reviewId: 'review', signBy: '2026-12-20' },
          probation: { state: 'overdue', date: '2026-12-10' },
        },
      }),
    ).toEqual({ status: 'risk', text: 'Experiência venceu em 10 de dez e mais 2' })
    expect(lineOf({ actions: { probation: { state: 'waiting', date: '2026-12-24' } } })).toEqual({
      status: 'warn',
      text: 'Experiência até 24 de dez',
    })
  })

  it('leaves out a request someone else decides', () => {
    const board = {
      ...boardExample,
      people: [],
      pending: boardExample.pending.map((card) => ({ ...card, canDecide: false })),
    }
    expect(lineOf({ board })).toEqual({ status: null, text: 'Analista de Gente' })
  })

  it('says who is out today and until when, and never counts a request still waiting', () => {
    expect(lineOf({ board: awayBoard('vacation', '2026-12-10', '2026-12-18') })).toEqual({
      status: 'info',
      text: 'De férias até 18 de dez',
    })
    expect(lineOf({ board: awayBoard('day_off', today, today) }).text).toBe('De folga hoje')
    expect(lineOf({ board: awayBoard('vacation', '2026-12-17', '2026-12-18') }).status).toBeNull()
    expect(lineOf({ board: awayBoard('vacation', '2026-12-10', '2026-12-18', 'pending') }).status).toBeNull()
  })

  it('tells a long time without a talk, then the role when there is nothing to say', () => {
    expect(lineOf({ contact: contact({ late: true, daysWithout: 23 }) })).toEqual({
      status: 'risk',
      text: 'Sem conversa há 23 dias',
    })
    expect(lineOf({ contact: contact({ daysWithout: 3 }) })).toEqual({
      status: null,
      text: 'Analista de Gente',
    })
    expect(lineOf({}, member({ positionTitle: null })).text).toBe('2 anos e 3 meses de casa')
    expect(lineOf({}, member({ group: 'arriving', startDate: '2027-01-05' }))).toEqual({
      status: 'idle',
      text: 'Chega 5 de jan',
    })
  })

  it('still has a line when the calendar of the team does not open', () => {
    expect(lineOf({ board: null })).toEqual({ status: null, text: 'Analista de Gente' })
  })
})

describe('the summary of the team', () => {
  const team: MyTeam = {
    size: 2,
    sections: [
      {
        leader: { id: id('marta'), name: 'Marta Quintela', positionTitle: null },
        direct: true,
        people: [member(), member({ id: id('joana'), name: 'Joana Prates' })],
      },
    ],
  }

  it('counts who is out, and says vacation only when it is all vacation', () => {
    expect(whoIsOut(team, quietBoard, today)).toBe('.')
    expect(whoIsOut(team, null, today)).toBe('.')
    const onVacation = awayBoard('vacation', '2026-12-10', '2026-12-18')
    expect(whoIsOut(team, onVacation, today)).toBe(', 1 de férias.')
    const [section] = team.sections
    if (!section) throw new Error('the team has no section')
    const withLeave: MyTeam = {
      ...team,
      sections: [
        {
          ...section,
          people: [member(), member({ id: id('joana'), group: 'on_leave', status: 'on_leave' })],
        },
      ],
    }
    expect(whoIsOut(withLeave, onVacation, today)).toBe(', 2 fora hoje.')
  })
})

describe('the team on the phone', () => {
  const view = (key: string, more: Partial<Parameters<typeof TeamView>[0]> = {}) =>
    show(
      <TeamView
        team={teamOf(key)}
        signals={{ actions: {}, board: quietBoard }}
        contacts={[]}
        promotions={[]}
        areas={[]}
        viewerId={id(key)}
        today={today}
        {...more}
      />,
    )

  it('shows the people of the viewer before the teams below, each with a way to the person', () => {
    const html = view('jorge')
    const own = html.indexOf('>Pessoas</h2>')
    expect(own).toBeGreaterThan(-1)
    expect(html.indexOf('Com Lívia Moraes')).toBeGreaterThan(own)
    for (const key of ['livia', 'sofia', 'diego', 'murilo', 'clara']) {
      expect(html).toContain(`href="/me/team/people/${id(key)}"`)
    }
  })

  it('draws the weeks only for who reports to the viewer and has already started', () => {
    const section = { leader: { id: id('marta'), name: 'Marta Quintela', positionTitle: null }, direct: true }
    const rows = (people: TeamMember[], direct = true) =>
      show(
        <MemberRows
          section={{ ...section, direct, people }}
          signals={{ actions: {}, board: null }}
          contacts={[contact()]}
          today={today}
        />,
      )
    expect(rows([member()])).toContain('class="ld-weeks"')
    expect(rows([member({ group: 'arriving' })])).not.toContain('ld-weeks')
    expect(rows([member()], false)).not.toContain('ld-weeks')
  })

  it('keeps the name on screen while what waits is still loading', () => {
    const html = view('marta', { signals: undefined, promotions: undefined })
    expect(html).toContain('Caetano Ribas')
    expect(html).toContain('sk-bone')
    expect(html).not.toContain('>Do time</h2>')
  })

  it('offers the viewer their own page when nobody reports to them', () => {
    const html = view('lara')
    expect(html).toContain('Ninguém responde a você')
    expect(html).toContain('href="/me/data"')
  })

  it('lists the changes of role of the team with a way to each one', () => {
    const html = show(
      <Changes
        requests={openPromotionsExample().requests}
        team={teamOf('marta')}
        viewerId={id('marta')}
        today={today}
      />,
    )
    expect(html).toContain('Mudanças de cargo')
    expect(html).toContain('Caetano Ribas')
    expect(html).toMatch(/href="\/promotions\/[0-9a-f-]+"/)
    expect(show(<Changes requests={[]} team={teamOf('marta')} viewerId={id('marta')} today={today} />)).toBe(
      '',
    )
  })

  it('leads to every area of the team with one line about each', () => {
    expect(areas).toHaveLength(6)
    expect(areas?.every(({ useSummary }) => useSummary)).toBe(true)
    const html = show(
      <Areas items={(areas ?? []).map((item) => ({ ...item, useSummary: () => 'Resumo' }))} />,
    )
    for (const { to } of areas ?? []) expect(html).toContain(`href="${to}"`)
    expect(html.match(/Resumo/g)).toHaveLength(6)
  })

  it('leaves the area without a line when its summary does not open', () => {
    const [area] = areas ?? []
    if (!area) throw new Error('the team has no area')
    const html = show(<Areas items={[{ ...area, useSummary: () => null }]} />)
    expect(html).toContain(area.label)
    expect(html).not.toContain('phn-row-detail')
  })

  it('opens with the shape of the page and its actions in the header', () => {
    const html = renderSignedIn('/me/team', leader, features)
    expect(html).toContain('<h1>Time</h1>')
    expect(html).toContain('Carregando o seu time')
    expect(html).not.toContain('mt-card')
  })
})

describe('the requests a leader opens from the phone', () => {
  it.each([
    ['/me/team/change', 'Propor mudança'],
    ['/me/team/offboarding', 'Pedir desligamento'],
  ])('opens %s as a page that closes', (path, title) => {
    const html = renderSignedIn(path, leader, features)
    expect(html).toContain('aria-label="Fechar"')
    expect(html).toMatch(new RegExp(`<h1[^>]*>${title}</h1>`))
    expect(html).not.toContain('aria-label="Menu principal"')
  })

  it('offers only who already started', () => {
    const team = teamOf('livia')
    expect(team.sections.flatMap(({ people }) => people).map(({ name }) => name)).toContain('Murilo Dantas')
    expect(presentMembers(team).map(({ name }) => name)).not.toContain('Murilo Dantas')
  })

  it('asks for the people before it lets the leader send', () => {
    const people = Array.from({ length: 8 }, (_, index) => ({ id: `p${index}`, name: `Pessoa ${index}` }))
    const form = (options: typeof people) => show(<PhoneOffboardingForm people={options} onSent={nothing} />)
    const html = form(people)
    expect(html.match(/role="checkbox"/g)).toHaveLength(8)
    expect(html).toContain('Escolha ao menos uma pessoa')
    expect(html).toMatch(/<button type="submit"[^>]*disabled=""/)
    expect(html).not.toContain('Buscar no time')
    expect(form([...people, { id: 'p8', name: 'Pessoa 8' }])).toContain('Buscar no time')
  })

  it('leaves the cancel button to the dialog of the wide screen', () => {
    const form = (onPage: boolean) =>
      show(
        <ProposeForm
          people={[{ id: id('caetano'), name: 'Caetano Ribas' }]}
          requests={[]}
          onPage={onPage}
          onOpened={nothing}
          onClose={onPage ? undefined : nothing}
        />,
      )
    expect(form(true)).toContain('class="phn-send"')
    expect(form(true)).not.toContain('Voltar')
    expect(form(false)).toContain('class="pr-form-actions"')
    expect(form(false)).toContain('Voltar')
  })
})
