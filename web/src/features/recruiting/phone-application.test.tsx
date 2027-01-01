import type { ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import { renderSignedIn } from '../../app/test-render.js'
import { fixtureSession } from '../../session/fixture-session.js'
import { SessionProvider } from '../../session/session-context.js'
import { buildExampleData, exampleIds, exampleInterviewId } from './api/example-data.js'
import type { Application, ConversationHold, Interview } from './api/schemas.js'
import {
  applicationRoute,
  forwardOf,
  momentRoute,
  newestRead,
  partAt,
  partRoute,
  refusalOf,
  waitsInPeopleOps,
  whoDecides,
} from './application-model.js'
import { feature } from './feature.js'
import { ApplicationBones, PhoneApplication } from './phone-application.js'
import {
  AssessmentPart,
  HistoryPart,
  ReadingPart,
  RecordingPart,
  TalkPart,
} from './phone-application-parts.js'

vi.mock('../../phone/use-phone.js', () => ({ usePhone: () => true }))

const now = new Date(2026, 11, 15, 15, 0)
const data = buildExampleData(now)
const marina = data.applications[0] as Application
const igor = data.applications[1] as Application
const interview = marina.evidence.interviews?.[0] as Interview
const decision = marina.stageDecision as NonNullable<Application['stageDecision']>
const page = applicationRoute(marina.opening.id, marina.id)
const viewer = { id: fixtureSession.person.id, name: fixtureSession.person.name }
const agentTalks: ConversationHold = {
  id: marina.id,
  takenOverBy: null,
  takenOverAt: null,
}
const nothing = () => undefined

const show = (node: ReactNode) =>
  renderToStaticMarkup(
    <SessionProvider session={fixtureSession}>
      <MemoryRouter>{node}</MemoryRouter>
    </SessionProvider>,
  )

const view = (application: Application = marina, follows = false) =>
  show(
    <PhoneApplication
      application={application}
      hold={agentTalks}
      viewer={viewer}
      follows={follows}
      now={now}
      onStale={nothing}
    />,
  )

const withLeader: Application = {
  ...marina,
  opening: { ...marina.opening, leader: { id: viewer.id, name: viewer.name } },
}

describe('where each part of an application lives', () => {
  it('writes and reads the address of a part', () => {
    const route = partRoute(page, 'recording', { interview: interview.id, at: 402 })
    expect(route).toBe(`${page}?see=recording&interview=${interview.id}&at=402`)
    expect(partAt(new URLSearchParams(route.split('?')[1]))).toEqual({
      see: 'recording',
      interview: interview.id,
      at: 402,
    })
  })

  it('ignores an address that does not exist', () => {
    expect(partAt(new URLSearchParams('see=salary&at=-3'))).toEqual({ see: null, interview: null, at: null })
    expect(partAt(new URLSearchParams('see=talk'))).toEqual({ see: 'talk', interview: null, at: null })
  })

  it('takes each moment of the timeline to its record', () => {
    const to = (kind: string) =>
      momentRoute(page, marina, marina.timeline.find((item) => item.kind === kind)?.target ?? null)
    expect(to('interview')).toBe(`${page}?see=reading&interview=${exampleInterviewId}`)
    expect(to('messages')).toBe(`${page}?see=talk`)
    expect(to('assessment')).toBe(`${page}?see=assessment`)
    expect(to('trial')).toMatch(/^\/me\/openings\/.+\/calls\//)
    expect(to('applied')).toBeNull()
    expect(momentRoute(page, igor, { tab: 'messages', id: null })).toBeNull()
  })
})

describe('who decides and what the decision says', () => {
  it('passes to the next stage by the decision that waits', () => {
    expect(forwardOf(marina, 'Marina', viewer.id)).toMatchObject({
      label: 'Passar para a conversa com Pedro Almeida',
      ask: 'Passar Marina para a conversa com Pedro Almeida?',
      done: 'Marina segue para a conversa com Pedro Almeida.',
      doubt: null,
      leads: true,
      decisionId: decision.id,
    })
  })

  it('speaks to the leader when the next conversation is with them', () => {
    expect(forwardOf(withLeader, 'Marina', viewer.id)).toMatchObject({
      label: 'Passar para a conversa comigo',
      ask: 'Passar Marina para a conversa com você?',
      done: 'Marina segue para a conversa com você.',
    })
  })

  it('warns when the decision goes against the reading', () => {
    const against = { ...marina, stageDecision: { ...decision, suggestion: 'reject' as const } }
    expect(forwardOf(against, 'Marina', viewer.id)).toMatchObject({
      doubt: 'A IA sugere não seguir.',
      leads: false,
    })
  })

  it('approves for the offer when there is no reading to decide', () => {
    expect(forwardOf(igor, 'Igor', viewer.id)).toMatchObject({
      label: 'Aprovar para proposta',
      decisionId: null,
    })
    expect(refusalOf(igor, 'Igor')).toEqual({ label: 'Reprovar com devolutiva', ask: 'Reprovar Igor?' })
  })

  it('offers nothing to who cannot decide', () => {
    const waiting = { ...marina, stageDecision: null, allowedActions: [] }
    expect(forwardOf(waiting, 'Marina', viewer.id)).toBeNull()
    expect(refusalOf(waiting, 'Marina')).toBeNull()
  })

  it('does not call it a rejection when the person already works here', () => {
    const insider = { ...marina, stageDecision: { ...decision, insider: true } }
    expect(refusalOf(insider, 'Marina')).toEqual({
      label: 'Não seguir',
      ask: 'Não seguir com Marina?',
    })
  })

  it('says who decides only about the stage the person is in', () => {
    const current = { ...interview, stage: 'Conversa com líder' }
    expect(whoDecides(marina, interview, viewer.id)).toBeNull()
    expect(whoDecides(marina, current, viewer.id)).toBe('leader')
    const waiting = { ...withLeader, stageDecision: null, allowedActions: [] }
    expect(whoDecides(waiting, current, viewer.id)).toBe('people_team')
    expect(whoDecides({ ...marina, stageDecision: null, allowedActions: [] }, current, viewer.id)).toBeNull()
  })

  it('reads the newest interview that has a reading', () => {
    const older = { ...interview, id: 'older', startsAt: '2026-11-01T12:00:00.000Z' }
    const next = { ...interview, id: 'next', startsAt: '2026-12-20T12:00:00.000Z', summary: null }
    const evidence = { ...marina.evidence, interviews: [older, interview, next] }
    expect(newestRead({ ...marina, evidence })?.id).toBe(interview.id)
    expect(newestRead(igor)).toBeNull()
  })
})

describe('the application on the phone', () => {
  it('opens with the reading, the requirements and the decision', () => {
    const html = view()
    expect(html).toContain('<h2>Marina Duarte</h2>')
    expect(html).toContain('Conversa com Gente, 12/dez, 41 min, com Joana')
    expect(html).toContain('<b>A IA sugere seguir.</b> Mostrou vendas por telefone com meta batida')
    expect(html).toContain('<span class="phn-group-count">1 de 2</span>')
    expect(html).toContain(`${page}?see=recording&amp;interview=${interview.id}&amp;at=245`)
    expect(html).toContain('minuto 4:05')
    expect(html.indexOf('A leitura da IA')).toBeLessThan(html.indexOf('Requisitos'))
    expect(html).toContain('>Passar para a conversa com Pedro Almeida</button>')
    expect(html).toContain('>Reprovar</button>')
  })

  it('keeps every block of the page of the computer', () => {
    const html = view()
    for (const block of [
      'Sinais da conversa',
      'Ler a transcrição',
      'Para a conversa de quarta com o Pedro',
      'Pergunte',
      'Provas',
      'Faltou: Não perguntou quem decide',
      'Foi direto ao ponto 9, Marcou retorno 8',
      'Dinâmica',
      'Etapas',
      'etapa atual, Pedro, qua 10h',
      'Abrir currículo (PDF)',
      'Ver LinkedIn',
      'Quem indicou',
      'Conversa com Marina',
      'Linha do tempo',
    ])
      expect(html).toContain(block)
  })

  it('shows what waits in the company side only to who follows hiring', () => {
    const asked = {
      ...marina,
      teamQuestions: [
        { id: marina.id, question: 'Tem vale?', at: now.toISOString(), answer: null, draft: null },
      ],
    }
    expect(waitsInPeopleOps(asked, 'Marina')).toEqual([
      'Marina deixou uma pergunta para Gente',
      'A IA escreveu a resposta e espera seu ok.',
    ])
    expect(view(asked)).not.toContain('Ver em Gente e DP')
    expect(view(asked, true)).toContain(`href="/openings/${marina.opening.id}/applications/${marina.id}"`)
    expect(view(igor, true)).toContain('Ver em Gente e DP')
  })

  it('hides the recording from who did not interview', () => {
    const closed = { ...interview, transcript: false, video: false }
    const html = view({ ...marina, evidence: { ...marina.evidence, interviews: [closed] } })
    expect(html).toContain('Só o time de Gente e quem entrevistou abrem a gravação e a transcrição.')
    expect(html).not.toContain('see=recording')
    expect(html).toContain('minuto 4:05')
  })

  it('says how it ended and stops offering decisions', () => {
    const html = view({
      ...marina,
      allowedActions: [],
      stageDecision: null,
      closure: {
        status: 'rejected',
        stage: 'Conversa com Gente',
        at: '2026-12-14T15:00:00.000Z',
        cause: 'stated',
        score: null,
        minScore: null,
        reason: 'Faltou mostrar a rotina.',
        byAgent: false,
        feedback: 'pending',
        feedbackAt: null,
        undoId: marina.id,
        aiWritesOnReopen: false,
      },
    })
    expect(html).toContain('Candidatura encerrada em Conversa com Gente, em 14/dez.')
    expect(html).toContain('Faltou mostrar a rotina.')
    expect(html).toContain('A devolutiva ainda não saiu.')
    expect(html).not.toContain('Dá para trazer')
    expect(html).not.toContain('cdt-foot')
    expect(html).not.toContain('Pergunte')
  })

  it('tells what is still to come when nobody talked yet', () => {
    const html = view(igor)
    expect(html).toContain('As provas aparecem aqui conforme a pessoa passa pelas etapas.')
    expect(html).toContain('A IA ainda não preparou o resumo para a próxima conversa.')
    expect(html).toContain('Pedir algo à IA')
    expect(html).toContain('>Aprovar para proposta</button>')
  })

  it('explains the reading of who already works here', () => {
    const html = view({ ...marina, stageDecision: { ...decision, insider: true } })
    expect(html).toContain('A IA leu a jornada na casa e sugere seguir')
    expect(html).toContain('>Não seguir</button>')
  })
})

describe('the parts of the application', () => {
  it('opens an older reading on its own', () => {
    const html = show(
      <ReadingPart interview={interview} application={marina} page={page} viewerId={viewer.id} now={now} />,
    )
    expect(html).toContain('A leitura da IA')
    expect(html).toContain('Sinais da conversa')
    expect(html).not.toContain('cdt-foot')
  })

  it('opens the recording at the minute, without leaving the page', () => {
    const html = show(
      <RecordingPart interview={{ ...interview, video: true, transcript: false }} at={402} now={now} />,
    )
    expect(html).toContain(`src="/api/recruiting/interviews/${interview.id}/recording#t=402"`)
    expect(html).toContain('playsInline=""')
    expect(show(<RecordingPart interview={interview} at={null} now={now} />)).not.toContain('<video')
  })

  it('shows the whole conversation and asks the AI only when it can answer', () => {
    const talk = (application: Application, takenOverBy: string | null = null) =>
      show(
        <TalkPart
          application={application}
          hold={{ ...agentTalks, takenOverBy }}
          viewer={viewer}
          now={now}
          onAsk={async () => undefined}
        />,
      )
    expect(talk(marina).match(/phn-bubble/g)).toHaveLength(marina.evidence.messages.length)
    expect(talk(marina)).toContain('A IA conversa com Marina')
    expect(talk(marina)).toContain('aria-label="Peça algo sobre esta candidatura"')
    expect(talk(marina, viewer.id)).not.toContain('<textarea')
    expect(talk({ ...marina, allowedActions: [] })).not.toContain('<textarea')
    expect(talk(igor)).toContain('Nenhuma mensagem com Igor ainda.')
  })

  it('tells the story in order, with a way to each record', () => {
    const html = show(<HistoryPart application={marina} page={page} now={now} />)
    expect(html.match(/<li/g)).toHaveLength(marina.timeline.length)
    expect(html).toContain('Gravada, 41 min, 1 de 2 requisitos')
    expect(html).not.toContain(' · ')
    expect(show(<HistoryPart application={igor} page={page} now={now} />)).toContain(
      'A linha do tempo aparece quando a pessoa se candidata.',
    )
  })

  it('shows the answer and the conversation of the AI test', () => {
    const assessment = marina.evidence.assessment as NonNullable<Application['evidence']['assessment']>
    const html = show(<AssessmentPart assessment={assessment} name="Marina" />)
    expect(html).toContain('Nota 9,1, 14 min')
    expect(html).toContain('Resposta final')
    expect(html.match(/phn-bubble/g)).toHaveLength(assessment.conversation.length)
  })
})

describe('the page of the application', () => {
  it('waits with the shape of the page', () => {
    const html = renderSignedIn(page, fixtureSession, [feature])
    expect(html).toContain('Carregando a candidatura')
    expect(html).not.toContain('rc-application')
    expect(show(<ApplicationBones />)).toContain('aria-busy="true"')
  })

  it('leaves the page of the company side as it is', () => {
    const html = renderSignedIn(
      `/openings/${exampleIds.sdrOpening}/applications/${exampleIds.marinaApplication}`,
      fixtureSession,
      [feature],
    )
    expect(html).toContain('rc-application')
  })
})
