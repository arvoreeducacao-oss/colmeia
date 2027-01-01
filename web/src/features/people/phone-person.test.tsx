import type { ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import { examplePeopleIds } from '../../../../src/org/fixtures.js'
import { exampleProfileData } from '../../../../src/profile/fixtures.js'
import { loadProfile, type Profile } from '../../../../src/profile/profile.js'
import { inMemoryProfileSource } from '../../../../src/profile/source.js'
import { features } from '../../app/features.js'
import { renderSignedIn } from '../../app/test-render.js'
import { fixtureSession } from '../../session/fixture-session.js'
import { SessionProvider } from '../../session/session-context.js'
import type { PlanSummary } from '../development/api.js'
import { StartForm } from '../feedback/start-dialog.js'
import type { Contact } from '../leadership/api.js'
import { probationExamples } from '../reviews/probation-example.js'
import type { Board } from '../time/api.js'
import { boardExample } from '../time/example-data.js'
import { examplePersonTimeOff } from './example-data.js'
import { About, Hero, MemberView, Records, Waiting } from './phone-person.js'
import {
  type Growth,
  growthLines,
  headline,
  planLine,
  talkLine,
  timeOffLines,
  waitingLines,
} from './phone-person-state.js'
import type { MemberActions } from './team-actions.js'

vi.mock('../../phone/use-phone.js', () => ({ usePhone: () => true }))

const today = '2026-12-16'
const id = (key: string) => examplePeopleIds[key] as string
const leader = { ...fixtureSession, roles: ['employee' as const], leads: true }
const show = (node: ReactNode) =>
  renderToStaticMarkup(
    <SessionProvider session={leader}>
      <MemoryRouter>{node}</MemoryRouter>
    </SessionProvider>,
  )

async function profileOf(subject: string, viewer: string): Promise<Profile> {
  const profile = await loadProfile({
    source: inMemoryProfileSource(exampleProfileData),
    viewer: { personId: id(viewer), roles: ['employee'] },
    personId: id(subject),
    today,
  })
  if (!profile) throw new Error('missing example profile')
  return profile
}

const actions: MemberActions = {
  timeOff: 1,
  review: { cycleId: 'cycle 1', reviewId: 'review-1', signBy: '2026-12-20' },
  probation: { state: 'waiting', date: '2026-12-24' },
}

const cards = boardExample.pending.filter(({ personId }) => personId === id('caetano'))

describe('what waits for the leader of a person', () => {
  it('puts the decision of the experience first, then the time off, then the review', () => {
    const lines = waitingLines(id('caetano'), cards, actions, true)
    expect(cards).toHaveLength(1)
    expect(lines.map(({ title, detail }) => [title, detail])).toEqual([
      ['Decisão da experiência', 'Até 24 de dez'],
      ['Pedido de férias', '28/dez a 3/jan, 7 dias'],
      ['Avaliação para assinar', 'Até 20 de dez'],
    ])
    expect(lines.map(({ to }) => to)).toEqual([
      `/me/team/people/${id('caetano')}/probation`,
      undefined,
      '/me/team/reviews/cycle%201?review=review-1',
    ])
    expect(lines[1]?.card).toBe(cards[0])
  })

  it('asks for the decision of the experience only from who leads the person directly', () => {
    const keys = (decides: boolean, state: 'overdue' | 'waiting' | 'running') =>
      waitingLines('p', [], { timeOff: 0, review: null, probation: { state, date: today } }, decides).map(
        ({ status, detail }) => [status, detail],
      )
    expect(keys(true, 'overdue')).toEqual([['risk', 'Venceu em 16 de dez']])
    expect(keys(true, 'running')).toEqual([])
    expect(keys(false, 'overdue')).toEqual([])
    expect(waitingLines('p', [], undefined, true)).toEqual([])
  })

  it('leaves the block out when nothing waits', () => {
    expect(show(<Waiting lines={[]} board={boardExample} />)).toBe('')
    const html = show(
      <Waiting lines={waitingLines(id('caetano'), cards, actions, true)} board={boardExample} />,
    )
    expect(html).toContain('Espera você')
    expect(html).toContain('<span class="phn-group-count">3</span>')
    expect(html).toMatch(/<button type="button" class="phn-row" aria-haspopup="dialog">/)
  })
})

describe('the parts of the summary', () => {
  it('writes the balance with its deadline and the state of each request in words', () => {
    const lines = timeOffLines(examplePersonTimeOff)
    expect(lines[0]).toMatchObject({ title: '15 dias', detail: 'Saldo até 1 de maio de 2027' })
    expect(lines.slice(1).every(({ state, status }) => state && status)).toBe(true)
    const [period] = examplePersonTimeOff.periods
    if (!period) throw new Error('the example has a period')
    const [running] = timeOffLines({
      ...examplePersonTimeOff,
      requests: [],
      periods: [{ ...period, deadline: null, acquiredTo: '2027-10-01', estimated: true }],
    })
    expect(running?.detail).toBe('Saldo do período até 1 de outubro de 2027, estimado')
  })

  it('tells when the last talk was and when the next one is', () => {
    const person = { id: id('caetano'), name: 'Caetano Ribas', preferredName: null }
    const contact: Contact = {
      person,
      lastAt: null,
      channel: null,
      kind: null,
      daysWithout: 3,
      late: false,
      inPeriod: true,
      weeks: [],
    }
    const now = new Date('2026-12-16T15:00:00Z')
    expect(talkLine(contact, null, now)).toEqual({
      title: 'Última conversa há 3 dias',
      detail: 'Nenhuma 1:1 marcada',
      status: null,
    })
    expect(talkLine({ ...contact, daysWithout: null, late: true }, [], now)).toMatchObject({
      title: 'Nenhuma conversa registrada',
      status: 'risk',
    })
  })

  const plan: PlanSummary = {
    id: 'plan-1',
    person: null,
    leader: null,
    source: 'request',
    status: 'active',
    actionsTotal: 4,
    actionsDone: 1,
    nextDueOn: null,
    nextCheckInOn: null,
    lastCheckInAt: null,
    draftedAt: null,
    approvedAt: null,
    closedAt: null,
    stalled: null,
  }

  it('shows the plan in progress before a closed one', () => {
    expect(planLine([{ ...plan, id: 'old', status: 'closed' }, plan])).toMatchObject({
      detail: '1 de 4 ações feitas',
      status: null,
      to: '/me/team/development/plans/plan-1',
    })
    expect(planLine([{ ...plan, stalled: 'overdue' }]).status).toBe('warn')
    expect(planLine([])).toMatchObject({ detail: 'Nenhum plano ainda', to: '/me/team/development' })
  })

  it('hides the parts the viewer cannot read and never repeats the experience that waits', () => {
    const { diego } = probationExamples
    const hidden: Growth = { plans: null, signed: null, trial: null }
    expect(growthLines('p', hidden, false)).toEqual([])
    const running = { ...hidden, trial: { ...diego, waitingDecision: false, risk: false } }
    expect(growthLines('p', running, false)).toMatchObject([
      { title: 'Experiência', detail: 'Dia 82 de 90', to: '/me/team/people/p/probation' },
    ])
    expect(growthLines('p', running, true)).toEqual([])
    expect(growthLines('p', { ...hidden, signed: 0 }, false)).toMatchObject([
      { detail: 'Nenhuma assinada ainda', to: undefined },
    ])
    expect(growthLines('p', { ...hidden, signed: 2 }, false)).toMatchObject([
      { detail: '2 assinadas', to: '?tab=journey' },
    ])
  })
})

describe('the page of a person of the team on the phone', () => {
  const view = (profile: Profile, tab: 'summary' | 'journey' | 'about' = 'summary') =>
    show(
      <MemberView
        profile={profile}
        signals={{ actions: { [profile.person.id]: actions }, board: boardExample }}
        session={leader}
        today={today}
        view={tab}
        onView={() => undefined}
      />,
    )

  it('opens with the person, the three parts and what waits before the rest', async () => {
    const html = view(await profileOf('caetano', 'marta'))
    expect(html).toContain('Analista de Gente, 2 anos de casa')
    for (const tab of ['Resumo', 'Percurso', 'Sobre']) expect(html).toContain(`>${tab}</button>`)
    expect(html.indexOf('Espera você')).toBeGreaterThan(-1)
    expect(html.indexOf('Espera você')).toBeLessThan(html.indexOf('Férias e folgas'))
    expect(html.indexOf('Férias e folgas')).toBeLessThan(html.indexOf('Conversas'))
    expect(html.indexOf('Conversas')).toBeLessThan(html.indexOf('Desenvolvimento'))
  })

  it('never offers the pay, the clock balance or the personal data to who leads', async () => {
    const profile = await profileOf('caetano', 'marta')
    for (const tab of ['summary', 'journey', 'about'] as const)
      expect(view(profile, tab)).not.toMatch(/Remuneração|Salário|Banco de horas|CPF|Dados pessoais/)
  })

  it('shows the talks only to who leads the person directly', async () => {
    const html = view({ ...(await profileOf('caetano', 'marta')), leader: null })
    expect(html).not.toContain('Conversas')
    expect(html).not.toContain('Decisão da experiência')
  })

  it('says in the header that the person is away', async () => {
    const profile = await profileOf('caetano', 'marta')
    const away: Board = {
      ...boardExample,
      people: [
        {
          id: id('caetano'),
          name: 'Caetano Ribas',
          teamId: 'team-1',
          items: [
            {
              id: 'away',
              kind: 'vacation',
              status: 'approved',
              startDate: '2026-12-10',
              endDate: '2026-12-18',
              days: 9,
              belowMinimum: false,
            },
          ],
        },
      ],
    }
    expect(show(<Hero profile={profile} board={away} today={today} />)).toContain('De férias até 18 de dez')
    expect(show(<Hero profile={profile} board={null} today={today} />)).not.toContain('mbr-state')
  })

  it('does not count the time at the company of who has not started or has left', async () => {
    const { person } = await profileOf('caetano', 'marta')
    expect(headline({ ...person, startDate: '2026-12-10' }, today)).toBe(
      'Analista de Gente, menos de 1 mês de casa',
    )
    expect(headline({ ...person, arriving: true }, today)).toBe('Analista de Gente')
    expect(headline({ ...person, status: 'offboarded', positionTitle: null }, today)).toBe('')
  })

  it('links the people below to the same page and the ones above to the directory', async () => {
    const html = show(<About profile={await profileOf('livia', 'jorge')} />)
    expect(html).toContain(`href="/me/team/people/${id('diego')}"`)
    expect(html).toContain(`href="/people/${id('jorge')}"`)
    expect(html).toContain('href="mailto:livia@example.com"')
  })

  it('opens with the shape of the page', () => {
    const html = renderSignedIn(`/me/team/people/${id('caetano')}`, leader, features)
    expect(html).toContain('mbr-bone-tabs')
    expect(html).not.toContain('pp-hero')
  })

  it('shows ten records and a way to the rest', () => {
    const records = Array.from({ length: 12 }, (_, index) => ({
      key: `r${index}`,
      title: `Registro ${index}`,
      on: '2026-03-01',
      note: null,
      to: `/past/${index}`,
    }))
    const html = show(<Records id="past" title="Registros antigos" records={records as never} />)
    expect(html.match(/class="phn-row"/g)).toHaveLength(10)
    expect(html).toContain('12')
    expect(show(<Records id="past" title="Registros antigos" records={[]} />)).toBe('')
  })
})

describe('the feedback that starts on the page of the person', () => {
  it('names the person instead of asking who it is for', () => {
    const nothing = () => undefined
    const person = { id: id('caetano'), name: 'Caetano Ribas' }
    const html = show(
      <StartForm mode="offer" people={[]} person={person} onClose={nothing} onSaved={nothing} />,
    )
    expect(html).toContain('<span>Para quem</span>Caetano Ribas')
    expect(html).not.toContain('role="combobox"')
  })
})
