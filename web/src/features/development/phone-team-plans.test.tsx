import type { ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { createMemoryRouter, MemoryRouter, RouterProvider } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { features } from '../../app/features.js'
import { TeamScope } from '../../app/team-scope.js'
import { renderSignedIn } from '../../app/test-render.js'
import { fixtureSession } from '../../session/fixture-session.js'
import { SessionProvider } from '../../session/session-context.js'
import { contentOf, type Plan, type PlanCandidate, type PlanSummary } from './api.js'
import { exampleCandidates, examplePlan, examplePlans } from './example.js'
import { PhonePlanForm } from './phone-edit-plan.js'
import { PhoneNewPlan } from './phone-new-plan.js'
import { closeText, MissingPlan, mentorShown, planHome, TeamPlan } from './phone-team-plan.js'
import { firstPeople, PhoneTeamPlans, searchFrom } from './phone-team-plans.js'
import { firstBlank, hasRoomForMentor, mentorsOf, withMentor } from './plan-edit.js'

vi.mock('../../phone/use-phone.js', () => ({ usePhone: () => true }))

beforeEach(() => {
  vi.useFakeTimers({ now: new Date('2026-12-16T15:00:00Z'), toFake: ['Date'] })
})

afterEach(() => {
  vi.useRealTimers()
})

const today = '2026-12-16'
const nothing = () => undefined
const show = (node: ReactNode, at = '/me/team/development') =>
  renderToStaticMarkup(
    <MemoryRouter initialEntries={[at]}>
      <SessionProvider session={fixtureSession}>
        <TeamScope>{node}</TeamScope>
      </SessionProvider>
    </MemoryRouter>,
  )
const count = (html: string, text: string) => html.split(text).length - 1

const list = (
  plans: readonly PlanSummary[],
  candidates: readonly PlanCandidate[] | 'failed' = [],
  search = '',
) =>
  show(
    <PhoneTeamPlans plans={plans} candidates={candidates} onAsk={nothing} />,
    `/me/team/development${search}`,
  )
const panel = (plan: Plan) =>
  show(<TeamPlan plan={plan} today={today} onChanged={nothing} onStale={nothing} />)

const toApprove = () => examplePlan('plan-bruna')
const active = () => examplePlan('plan-igor')
const people = (total: number): PlanCandidate[] =>
  Array.from({ length: total }, (_, index) => ({
    id: `p-${index}`,
    name: `Pessoa ${index}`,
    preferredName: null,
    positionTitle: null,
    teamName: null,
  }))

describe('the plans of the team on the phone', () => {
  it('puts the stalled plans first and says where each one is', () => {
    const html = list(examplePlans(), exampleCandidates())
    expect(html).toContain('<b>2 parados</b>, 5 PDIs.')
    expect(html.indexOf('Liderança sem aprovar')).toBeLessThan(html.indexOf('Em andamento</span>'))
    expect(html).toContain('A IA está rascunhando')
    expect(html).toContain('1 de 4')
    expect(html).toContain('href="/me/team/development/plans/plan-bruna"')
    expect(html).toContain('Ainda sem PDI')
    expect(html).toContain('Lara Mendes')
  })

  it('counts each state and keeps the chosen one in the address', () => {
    expect(list(examplePlans())).toContain('Para aprovar, 3')
    const stalled = list(examplePlans(), exampleCandidates(), '?state=stalled')
    expect(stalled).toContain('Caio Nogueira')
    expect(stalled).not.toContain('Igor Matos')
    expect(stalled).not.toContain('Ainda sem PDI')
  })

  it('leaves out the states nobody is in', () => {
    const html = list(examplePlans().filter(({ status }) => status === 'active'))
    expect(html).toContain('Parados, 1')
    expect(html).not.toContain('Para aprovar,')
  })

  it('searches a long list and shortens the people without a plan', () => {
    const html = list(examplePlans(), people(searchFrom))
    expect(html).toContain('type="search"')
    expect(html).toContain(`Ver as ${searchFrom} pessoas`)
    expect(count(html, 'aria-haspopup="dialog"')).toBe(firstPeople)
    expect(list(examplePlans(), exampleCandidates())).not.toContain('type="search"')
    expect(list(examplePlans(), people(searchFrom), '?q=zzz')).toContain('Ninguém com &quot;zzz&quot;.')
  })

  it('says so when the people without a plan do not load', () => {
    const html = list(examplePlans(), 'failed')
    expect(html).toContain('Não conseguimos carregar quem está sem PDI.')
    expect(html).toContain('Tentar de novo')
    expect(html).toContain('Caio Nogueira')
    expect(list(examplePlans(), 'failed', '?state=stalled')).not.toContain('quem está sem PDI')
  })

  it('explains an empty list and offers the first plan', () => {
    const html = list([])
    expect(html).toContain('Nenhum PDI ainda.')
    expect(html).toContain('Novo PDI')
  })

  it('opens in the phone frame', () => {
    const html = renderSignedIn('/me/team/development', fixtureSession, features)
    expect(html).toContain('phn-bar')
    expect(html).toContain('Carregando os PDIs')
    expect(html).not.toContain('dv-list')
  })
})

describe('asking for a plan', () => {
  it('opens with the person already picked', () => {
    const html = show(
      <PhoneNewPlan candidates={exampleCandidates()} initialPersonId="p-tiago" onCreated={nothing} />,
    )
    expect(html).toMatch(/aria-checked="true"[^>]*data-value="p-tiago"/)
    expect(html).toContain('Criar PDI')
  })

  it('says when everybody has one', () => {
    const html = show(<PhoneNewPlan candidates={[]} initialPersonId={null} onCreated={nothing} />)
    expect(html).toContain('já têm um PDI aberto')
    expect(html).not.toContain('Criar PDI')
  })
})

describe('the plan of someone in the team', () => {
  it('shows the draft to read before the approval and leaves the actions unmarked', () => {
    const html = panel(toApprove())
    expect(html).toContain('Bruna Teixeira')
    expect(html).toContain('Rascunho da IA')
    expect(html).toContain('A pessoa só vê o PDI depois da sua aprovação.')
    expect(html).toContain('Com base em: Reunião de resultado, 14/10; Feedback, 2/9')
    expect(html).toContain('Mentoria sugerida')
    expect(html).toContain('Fecha as maiores redes do time sem desconto')
    expect(html).toContain('Aprovar o PDI')
    expect(html).toContain('href="/me/team/development/plans/plan-bruna?edit=1"')
    expect(html).not.toContain('role="checkbox"')
  })

  it('marks the actions of a running plan and names the chosen mentor', () => {
    const html = panel(active())
    expect(html).toContain('Em andamento, 1 de 4 ações feitas')
    expect(count(html, 'role="checkbox"')).toBe(4)
    expect(html).toContain('Mentoria escolhida')
    expect(html).toContain('A IA passa na pessoa em 4 de fev.')
    expect(html).toContain('Encerrar o PDI')
    expect(html).not.toContain('Aprovar o PDI')
  })

  it('says you approved it when it was you', () => {
    const { id, name } = fixtureSession.person
    const html = panel({ ...active(), approvedBy: { id, name, preferredName: null } })
    expect(html).toContain('Aprovado por você em 22 de dez.')
  })

  it('only reads a closed plan', () => {
    const html = panel({
      ...active(),
      status: 'closed',
      closedAt: '2026-12-10T12:00:00Z',
      canEdit: false,
      canMarkActions: false,
      canClose: false,
    })
    expect(html).toContain('Encerrado em 10 de dezembro de 2026, 1 de 4 ações feitas')
    expect(html).not.toContain('role="checkbox"')
    expect(html).not.toContain('edit=1')
    expect(html).not.toContain('Trocar')
    expect(html).not.toContain('Encerrar o PDI')
  })

  it('waits while the agent writes', () => {
    const html = panel({ ...active(), status: 'drafting', content: null, canEdit: false, canClose: false })
    expect(html).toContain('A IA está escrevendo o PDI')
    expect(html).not.toContain('Encerrar o PDI')
  })

  it('tells what is still open before closing', () => {
    expect(closeText(active())).toBe('3 ações ainda estão abertas.')
    expect(closeText({ ...active(), actionsDone: 3 })).toBe('1 ação ainda está aberta.')
    expect(closeText({ ...active(), actionsDone: 4 })).toBe('Todas as ações foram feitas.')
    expect(closeText(toApprove())).toBe('Bruna ainda não viu este PDI.')
  })

  it('leads back to the list when the plan is out of the team', () => {
    expect(show(<MissingPlan />)).toContain('href="/me/team/development"')
  })
})

describe('the link the agent sends', () => {
  const viewer = (id: string, roles: typeof fixtureSession.roles) => ({
    person: { ...fixtureSession.person, id },
    roles,
  })

  it('takes each person to their own side of the plan', () => {
    expect(planHome(active(), viewer('p-igor', []))).toBe('/me/development?plan=plan-igor')
    expect(planHome(active(), viewer('p-otavio', []))).toBe('/me/team/development/plans/plan-igor')
    expect(planHome(active(), viewer('p-gente', ['people_team']))).toBe(null)
  })
})

describe('changing the plan', () => {
  const clara = { id: 'p-clara', name: 'Clara Bastos' }
  const actionsOf = (content: ReturnType<typeof contentOf>) => content.goals.flatMap(({ actions }) => actions)

  it('moves the mentoring to the new person, and the name in its title too', () => {
    const plan = toApprove()
    const before = contentOf(plan)
    const named = {
      goals: before.goals.map((goal) => ({
        ...goal,
        actions: goal.actions.map((action) =>
          action.kind === 'mentoring' ? { ...action, title: 'Três conversas com Paula Rocha' } : action,
        ),
      })),
    }
    const after = withMentor(named, clara, { today, before: mentorsOf(plan) })
    const mentoring = actionsOf(after).filter(({ kind }) => kind === 'mentoring')
    expect(mentoring).toHaveLength(1)
    expect(mentoring[0]).toMatchObject({ mentorId: 'p-clara', title: 'Três conversas com Clara Bastos' })
    expect(actionsOf(after)).toHaveLength(actionsOf(before).length)
  })

  it('adds a mentoring to the first goal with room', () => {
    const { goals } = contentOf(toApprove())
    const [first, second] = goals
    const action = first?.actions[0]
    if (!first || !second || !action) throw new Error('missing example goals')
    const full = {
      goals: [
        { ...first, actions: [1, 2, 3, 4].map((number) => ({ ...action, key: `action_1_${number}` })) },
        second,
      ],
    }
    const after = withMentor(full, clara, { today })
    expect(after.goals[0]?.actions).toHaveLength(4)
    expect(after.goals[1]?.actions.at(-1)).toMatchObject({
      key: 'action_2_3',
      kind: 'mentoring',
      title: 'Conversas de mentoria com Clara Bastos',
      dueOn: '2027-02-14',
      mentorId: 'p-clara',
    })
  })

  it('knows when there is no room for a mentor', () => {
    const plan = toApprove()
    expect(hasRoomForMentor(plan)).toBe(true)
    const goals = (plan.content?.goals ?? []).map((goal) => {
      const action = goal.actions[0]
      if (!action) throw new Error('missing example action')
      return {
        ...goal,
        actions: [1, 2, 3, 4].map((number) => ({
          ...action,
          key: `${goal.key}_${number}`,
          kind: 'practice' as const,
        })),
      }
    })
    expect(hasRoomForMentor({ ...plan, content: { goals } })).toBe(false)
  })

  it('shows the suggestion until someone else is chosen', () => {
    const plan = toApprove()
    expect(mentorShown(plan)?.reason).toContain('Fecha as maiores redes')
    const goals = (plan.content?.goals ?? []).map((goal) => ({
      ...goal,
      actions: goal.actions.map((action) =>
        action.kind === 'mentoring' ? { ...action, mentor: { ...clara, preferredName: null } } : action,
      ),
    }))
    expect(mentorShown({ ...plan, content: { goals } })).toEqual({ person: clara, reason: null })
  })

  it('finds the first field left blank', () => {
    const content = contentOf(toApprove())
    expect(firstBlank(content)).toBe(null)
    const [first, ...others] = content.goals
    if (!first) throw new Error('missing example goal')
    expect(firstBlank({ goals: [{ ...first, title: '  ' }, ...others] })).toEqual({
      goalKey: 'goal_1',
      actionKey: null,
    })
    const actions = first.actions.map((action, index) => (index === 1 ? { ...action, title: '' } : action))
    expect(firstBlank({ goals: [{ ...first, actions }, ...others] })).toEqual({
      goalKey: 'goal_1',
      actionKey: 'action_1_2',
    })
  })

  it('edits every goal, and says which words the AI wrote', () => {
    const plan = toApprove()
    const router = createMemoryRouter([
      { path: '/', element: <PhonePlanForm plan={plan} onSaved={nothing} onStale={nothing} /> },
    ])
    const html = renderToStaticMarkup(
      <SessionProvider session={fixtureSession}>
        <RouterProvider router={router} />
      </SessionProvider>,
    )
    expect(html).toContain('Objetivo 2')
    expect(count(html, 'Escrita pela IA')).toBe(plan.aiWritten.length)
    expect(count(html, 'aria-label="Tirar a ação')).toBe(4)
    expect(html).toContain('Mentoria com Paula Rocha')
    expect(html).toContain('Salvar')
  })
})
