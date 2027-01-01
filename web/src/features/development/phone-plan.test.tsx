import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import { features } from '../../app/features.js'
import { renderSignedIn } from '../../app/test-render.js'
import { fixtureSession } from '../../session/fixture-session.js'
import type { Plan } from './api.js'
import { exampleMine } from './example.js'
import { PlansView } from './phone-plan.js'

vi.mock('../../phone/use-phone.js', () => ({ usePhone: () => true }))

const today = '2026-12-16'
const mark = async () => {}

const show = (plans: readonly Plan[], chosen: string | null = null) =>
  renderToStaticMarkup(
    <MemoryRouter>
      <PlansView plans={plans} chosen={chosen} today={today} onMark={mark} />
    </MemoryRouter>,
  )

const own = (): Plan => {
  const [plan] = exampleMine()
  if (!plan) throw new Error('missing example plan')
  return plan
}

const closed = (plan: Plan): Plan => ({
  ...plan,
  id: 'plan old',
  status: 'closed',
  closedAt: '2025-12-10T12:00:00Z',
  canMarkActions: false,
  nextCheckInOn: null,
})

describe('my plan on the phone', () => {
  it('numbers the goals, keeps why and evidence, and makes the whole action a checkbox', () => {
    const html = show([own()])
    expect(html).toContain('1. Negociar valor sem dar desconto cedo')
    expect(html).toContain('2. Conduzir a reunião de resultado do time')
    expect(html).toContain('o desconto apareceu antes de a rede ver o valor')
    expect(html).toContain('Com base em: Reunião de resultado, 14/10; Feedback, 2/9')
    expect(html.match(/role="checkbox"/g)).toHaveLength(4)
    expect(html.match(/aria-checked="true"/g)).toHaveLength(1)
    expect(html).toContain('Mentoria com Paula Rocha, até 15 de fev')
  })

  it('says how much is done and when the AI talks to the person', () => {
    const html = show([own()])
    expect(html).toContain('1 de 4 ações feitas')
    expect(html).toContain('aria-valuenow="1"')
    expect(html).toMatch(/Aprovado por [^.]+\. A IA fala com você no Slack em/)
  })

  it('marks as late only the open actions whose date has passed', () => {
    const plan = own()
    const past: Plan = {
      ...plan,
      content: {
        goals: (plan.content?.goals ?? []).map((goal) => ({
          ...goal,
          actions: goal.actions.map((action) => ({ ...action, dueOn: '2026-11-01' })),
        })),
      },
    }
    expect(show([past]).match(/atrasada desde 1 de nov/g)).toHaveLength(3)
    expect(show([plan])).not.toContain('atrasada')
  })

  it('leaves the closed plans one tap away and never lets them be marked', () => {
    const plan = own()
    const html = show([plan, closed(plan)])
    expect(html).toContain('PDIs anteriores')
    expect(html).toContain('href="/me/development?plan=plan%20old"')
    const old = show([plan, closed(plan)], 'plan old')
    expect(old).toContain('Encerrado em 10 de dezembro de 2025, 1 de 4 ações feitas')
    expect(old).not.toContain('role="checkbox"')
    expect(old).toContain('aria-label="Feita"')
    expect(old).not.toContain('PDIs anteriores')
  })

  it('opens the last plan when every plan is closed, and explains when there is none', () => {
    expect(show([closed(own())])).toContain('Encerrado em 10 de dezembro de 2025')
    expect(show([])).toContain('Você ainda não tem PDI')
  })

  it('opens in the phone frame', () => {
    const html = renderSignedIn('/me/development', fixtureSession, features)
    expect(html).toContain('phn-bar')
    expect(html).toContain('Carregando o seu PDI')
    expect(html).not.toContain('dv-page')
  })
})
