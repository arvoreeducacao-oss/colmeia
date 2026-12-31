import { afterEach, describe, expect, it } from 'vitest'
import { loadOrganization, setOrganization } from '../../organization/index.js'
import { coachingSystem, personaSystem, type Scenario } from './call-prompts.js'
import { agentSystem, conversationText, judgeSystem } from './exercise-rules.js'
import { agentConfig } from './voice.js'

const scenario: Scenario = {
  id: 'scenario-1',
  status: 'active',
  title: 'First contact',
  kind: 'cold_call',
  difficulty: 'easy',
  personaName: 'Marta',
  personaRole: 'coordenadora',
  schoolName: 'Clínica Horizonte',
  persona: { manner: 'Educada.', facts: [], objections: [], acceptance: 'Ouve o motivo.' },
  briefing: ['Ligação curta.'],
  objective: 'Marcar uma conversa.',
  scorecard: ['Disse quem é?'],
  evalPrompt: null,
  voiceId: null,
  estimatedMinutes: 5,
}

const promptsOf = () =>
  [
    personaSystem(scenario),
    coachingSystem(scenario),
    agentSystem('# Script'),
    judgeSystem('control', 'Ask for the person who decides.'),
    conversationText([{ speaker: 'lead', text: 'Oi' }]),
    JSON.stringify(agentConfig({ llmUrl: 'https://colmeia.example/llm', secretId: 'secret-1' })),
  ].join('\n')

describe('the customer of the sales exercises', () => {
  afterEach(() => setOrganization(loadOrganization({})))

  it('is any company when the setting is empty', () => {
    const prompts = promptsOf()
    expect(prompts).toContain('at Clínica Horizonte, a company in Brazil.')
    expect(prompts).toContain('the AI sales agent of a product for companies in Brazil, talking to a company')
    expect(prompts).toContain('Company: Oi')
    expect(prompts).not.toMatch(/school/i)
  })

  it('is the one of the setting in every instruction of the AI', () => {
    setOrganization(
      loadOrganization({
        SALES_EXERCISE: JSON.stringify({ customer: 'animal clinic', product: 'a scheduling app' }),
      }),
    )
    const prompts = promptsOf()
    expect(prompts).toContain('at Clínica Horizonte, an animal clinic in Brazil.')
    expect(prompts).toContain('a practice phone call with an animal clinic employee')
    expect(prompts).toContain(
      'the AI sales agent of a scheduling app, talking to an animal clinic on WhatsApp.',
    )
    expect(prompts).toContain('moving the animal clinic toward a meeting')
    expect(prompts).toContain('You play an animal clinic employee')
    expect(prompts).toContain('Animal clinic: Oi')
    expect(prompts).not.toMatch(/\ba company\b/)
  })
})
