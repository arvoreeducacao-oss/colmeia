import type { ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import { renderSignedIn } from '../../app/test-render.js'
import { fixtureSession } from '../../session/fixture-session.js'
import { exampleRequestedOpening } from './api/mock.js'
import type {
  LeaderOpening,
  LeaderOpeningRow,
  LeaderOpenings,
  LeaderReading,
  RequestedOpening,
} from './api/schemas.js'
import { feature } from './feature.js'
import { peopleTeamTitle } from './my-openings-page.js'
import { AskExamples, DraftSoFar, turnsOf } from './phone-ask-opening.js'
import { PhoneOpening } from './phone-opening.js'
import { openingLine, PhoneOpenings } from './phone-openings.js'

vi.mock('../../phone/use-phone.js', () => ({ usePhone: () => true }))

const now = new Date('2026-12-18T15:00:00Z')
const openingId = '00000000-0000-4000-8000-000000000101'
const applicationId = '00000000-0000-4000-8000-000000000201'
const viewerId = '00000000-0000-4000-8000-000000000301'

const reading: LeaderReading = {
  openingId,
  openingTitle: 'Analista de Sucesso do Cliente',
  applicationId,
  name: 'Rita Exemplo',
  stage: 'Dinâmica',
  next: 'Conversa com líder',
  nextIsYou: true,
  decider: 'leader',
  suggestion: 'advance',
  reason: 'Mostrou os requisitos.',
  at: '2026-12-18T13:52:00.000Z',
  startsAt: '2026-12-15T13:00:00.000Z',
  durationSeconds: 2520,
  summary: 'Contou como recuperou duas escolas com um plano semanal.',
  met: 4,
  total: 5,
}

const row: LeaderOpeningRow = {
  id: openingId,
  title: 'Analista de Sucesso do Cliente',
  team: 'Sucesso do Cliente',
  group: 'open',
  status: 'open',
  createdAt: '2026-12-01T12:00:00.000Z',
  openedAt: '2026-12-06T12:00:00.000Z',
  closedAt: null,
  applications: 48,
  hired: 0,
  stages: [
    { key: 'screening', name: 'Triagem', owner: 'agent', active: 3 },
    { key: 'people_interview', name: 'Dinâmica', owner: 'people_team', active: 6 },
    { key: 'leader_interview', name: 'Conversa com líder', owner: 'leader', active: 2 },
  ],
  newReadings: 1,
}

const waiting: LeaderOpeningRow = {
  ...row,
  id: '00000000-0000-4000-8000-000000000102',
  title: 'Analista de Integração',
  group: 'with_people_team',
  status: 'intake',
  openedAt: null,
  applications: 0,
  stages: [],
  newReadings: 0,
}

const closed: LeaderOpeningRow = {
  ...row,
  id: '00000000-0000-4000-8000-000000000103',
  group: 'closed',
  status: 'closed',
  closedAt: '2026-11-26T12:00:00.000Z',
  hired: 1,
  newReadings: 0,
}

const mine: LeaderOpenings = {
  openings: [row, waiting, closed],
  newReadings: 1,
  latest: reading,
  activity: [
    {
      id: 'a',
      kind: 'interview_verdict',
      at: reading.at,
      openingTitle: reading.openingTitle,
      name: reading.name,
      stage: reading.stage,
      count: null,
    },
  ],
}

const opening: LeaderOpening = {
  id: openingId,
  title: row.title,
  team: row.team,
  group: 'open',
  status: 'open',
  openedAt: '2026-12-06T12:00:00.000Z',
  createdAt: '2026-12-01T12:00:00.000Z',
  headcount: 2,
  requestedBy: { id: viewerId, name: 'Pedro Exemplo' },
  peoplePartner: { id: '00000000-0000-4000-8000-000000000302', name: 'Joana Exemplo' },
  workplace: { mode: 'hybrid', city: 'São Paulo' },
  stages: row.stages.map(({ active, ...stage }) => ({ ...stage, count: active })),
  newReadings: [reading],
  withYou: [
    {
      applicationId: '00000000-0000-4000-8000-000000000202',
      name: 'Bruno Exemplo',
      interviewAt: null,
      enteredAt: '2026-12-18T12:30:00.000Z',
      previous: { stage: 'Dinâmica', met: 5, total: 5 },
    },
  ],
  withPeopleTeam: { stage: null, people: [] },
  activity: [],
}

const asking: RequestedOpening = {
  id: openingId,
  title: 'SDR Júnior',
  status: 'intake',
  teamName: 'Vendas Nordeste',
  headcount: 1,
  hiringManager: { id: 'p1', name: 'Renata Prado' },
  requestedBy: { id: 'p1', name: 'Renata Prado' },
  questions: exampleRequestedOpening.questions,
  answers: [],
  draft: null,
  stages: exampleRequestedOpening.stages,
}
const halfway: RequestedOpening = { ...asking, answers: [{ questionId: 'workplace', answer: 'Remoto' }] }
const drafted: RequestedOpening = {
  ...halfway,
  status: 'awaiting_approval',
  answers: [...halfway.answers, { questionId: 'english', answer: 'Não pede' }],
  draft: exampleRequestedOpening.draft,
}

const show = (node: ReactNode) => renderToStaticMarkup(<MemoryRouter>{node}</MemoryRouter>)
const nothing = () => undefined

describe('the openings of the leader on the phone', () => {
  it('leads with the newest interview, what the AI suggests and who decides', () => {
    const html = show(<PhoneOpenings data={mine} now={now} />)
    expect(html).toContain('<b>1 entrevista nova</b> para você ler, 1 vaga aberta.')
    expect(html).toContain('Entrevista nova, Analista de Sucesso do Cliente')
    expect(html).toContain('A IA sugere <b>seguir para a conversa com você</b>. Você decide.')
    expect(html).toContain('42 min')
    expect(html).toContain(`href="/me/openings/${openingId}/applications/${applicationId}"`)
  })

  it('says it when the AI is not sure or would not move on', () => {
    const suggests = (suggestion: LeaderReading['suggestion']) =>
      show(<PhoneOpenings data={{ ...mine, latest: { ...reading, suggestion } }} now={now} />)
    expect(suggests('unsure')).toContain('A IA não tem certeza. Você decide.')
    expect(suggests('reject')).toContain('A IA sugere <b>não seguir</b>. Você decide.')
  })

  it('groups the openings and tells in one line where each one is', () => {
    const html = show(<PhoneOpenings data={mine} now={now} />)
    for (const title of ['Abertas', 'Com Gente', 'Fechadas', 'Desde ontem']) expect(html).toContain(title)
    expect(openingLine(row, now)).toEqual({
      text: '1 entrevista nova, 48 candidaturas, 6 na dinâmica, 2 na conversa com você, aberta há 12 dias',
      status: 'info',
    })
    expect(openingLine({ ...row, newReadings: 0, stages: [] }, now)).toEqual({
      text: '48 candidaturas, a IA faz a triagem, aberta há 12 dias',
      status: null,
    })
    expect(openingLine(waiting, now)).toEqual({
      text: 'A IA espera as suas respostas, pedida em 1/dez',
      status: 'warn',
    })
    expect(openingLine(closed, now).text).toBe('Fechada em 26/nov, 1 contratação')
  })

  it('starts the summary with the openings when there is no new interview', () => {
    const html = show(
      <PhoneOpenings data={{ ...mine, newReadings: 0, latest: null, activity: [] }} now={now} />,
    )
    expect(html).toContain('>1 vaga aberta.</p>')
    expect(html).not.toContain('Ler a entrevista')
    expect(html).not.toContain('Desde ontem')
  })

  it('invites who never asked for an opening', () => {
    const html = show(
      <PhoneOpenings data={{ openings: [], newReadings: 0, latest: null, activity: [] }} now={now} />,
    )
    expect(html).toContain('Você ainda não pediu vaga pela Colmeia')
    expect(html).toContain('href="/me/openings/new"')
  })
})

describe('one opening on the phone', () => {
  const page = (over: Partial<LeaderOpening> = {}) =>
    show(<PhoneOpening opening={{ ...opening, ...over }} now={now} viewerId={viewerId} />)

  it('shows who waits, the stages with who takes care of each one and the facts', () => {
    const html = page()
    expect(html).toContain('<b>1 entrevista nova</b>, 1 pessoa esperando a conversa com você.')
    expect(html).toContain('Mostrou 4 de 5 requisitos')
    expect(html).toContain('A IA está marcando com a pessoa')
    expect(html).toContain('Dinâmica: 5 de 5 requisitos')
    expect(html).toContain('Quem cuida: A IA')
    expect(html).toContain('6 pessoas')
    expect(html).toContain('<dt>Quem pediu</dt><dd>Você</dd>')
    expect(html).toContain('<dt>Onde</dt><dd>Híbrida em São Paulo</dd>')
    expect(html).toContain('<dt>Aberta em</dt><dd>6/dez, aberta há 12 dias</dd>')
  })

  it('leaves out the groups nobody is in', () => {
    const html = page({ newReadings: [], withYou: [], stages: [] })
    expect(html).toContain('Ninguém esperando a conversa com você.')
    expect(html).not.toContain('Entrevistas novas')
    expect(html).not.toContain('Etapas')
  })

  it('takes the leader back to the questions the AI still has', () => {
    const html = page({ status: 'intake', openedAt: null, newReadings: [], withYou: [] })
    expect(html).toContain('A IA espera as suas respostas.')
    expect(html).toContain(`href="/me/openings/new?opening=${openingId}"`)
    expect(html).toContain('<dt>Pedida em</dt><dd>1/dez</dd>')
    expect(page()).not.toContain('Responder as perguntas')
  })

  it('names the stage with the people team once', () => {
    expect(peopleTeamTitle('Dinâmica')).toBe('Na dinâmica com Gente')
    expect(peopleTeamTitle('Conversa com Gente')).toBe('Na conversa com Gente')
    expect(peopleTeamTitle(null)).toBe('Com Gente')
  })
})

describe('asking for an opening on the phone', () => {
  const said = (over: Partial<Parameters<typeof turnsOf>[0]>) =>
    turnsOf({
      asked: 'Mais um SDR',
      opening: null,
      resumed: false,
      current: null,
      approves: false,
      ready: false,
      ...over,
    }).map(({ from, text }) => `${from}: ${text}`)

  it('keeps the whole conversation, question by question', () => {
    expect(said({})).toEqual([
      'ai: Conte do que você precisa. Eu monto a vaga e pergunto só o que faltar.',
      'you: Mais um SDR',
    ])
    expect(said({ opening: halfway, current: halfway.questions[1] ?? null }).slice(2)).toEqual([
      'ai: Montei com o que já sei. Faltam 2 respostas suas.',
      'ai: A pessoa trabalha de onde?',
      'you: Remoto',
      'ai: A vaga pede inglês?',
    ])
  })

  it('goes on from where a request stopped', () => {
    const turns = said({
      asked: null,
      opening: halfway,
      resumed: true,
      current: halfway.questions[1] ?? null,
    })
    expect(turns[0]).toBe('ai: Faltam algumas respostas para eu montar a vaga de SDR Júnior.')
    expect(turns.at(-1)).toBe('ai: A vaga pede inglês?')
  })

  it('ends by saying who acts next', () => {
    expect(said({ opening: drafted, ready: true }).at(-1)).toContain('Ela já foi para o time de Gente')
    expect(said({ opening: drafted, ready: true, approves: true }).at(-1)).toContain('Falta você conferir')
  })

  it('shows what the opening has so far, what is missing and where each part came from', () => {
    const draft = (over: RequestedOpening | null, asked: string | null = null) =>
      show(<DraftSoFar opening={over} pieces={{}} asking={asked} done={over === drafted} />)
    expect(draft(null)).toContain('sk-bone')
    const html = draft(halfway, 'english')
    expect(html).toContain('A vaga até aqui')
    expect(html).toContain('1 vaga, liderança de Renata Prado')
    expect(html).toContain('<dt>Onde trabalha</dt><dd>Remoto<small>Sua resposta</small></dd>')
    expect(html).toContain('<dt>Inglês</dt><dd><span class="is-asked">Falta responder</span></dd>')
    expect(html).toContain('Triagem (IA)')
    const done = draft(drafted)
    expect(done).toContain('<dt>Contrato</dt><dd>CLT<small>A IA sugeriu</small></dd>')
    expect(done).toContain('Você vai conversar com escolas do Nordeste')
    expect(done).not.toContain('Falta responder')
  })

  it('offers examples to start from', () => {
    expect(show(<AskExamples onPick={nothing} />).match(/<button/g)).toHaveLength(3)
  })

  it('opens the conversation instead of the page of the computer', () => {
    const html = renderSignedIn('/me/openings/new', fixtureSession, [feature])
    expect(html).toContain('aria-label="Do que você precisa?"')
    expect(html).toContain('aria-label="Enviar pedido" disabled=""')
    expect(html).not.toContain('orq-body')
    expect(renderSignedIn('/me/openings', fixtureSession, [feature])).not.toContain('mo-head')
    expect(renderSignedIn('/openings/new', fixtureSession, [feature])).toContain('orq-body')
  })
})
