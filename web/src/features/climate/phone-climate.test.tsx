import type { ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { features } from '../../app/features.js'
import { asLeader, TeamScope } from '../../app/team-scope.js'
import { renderSignedIn } from '../../app/test-render.js'
import { fixtureSession } from '../../session/fixture-session.js'
import { SessionProvider } from '../../session/session-context.js'
import type { ResultGroup, SurveyResults } from './climate-api.js'
import { climateExamples, exampleResults, exampleSurvey, exampleSurveys } from './climate-example.js'
import { PhonePlan, PhoneSurveyList, PhoneSurveyResults } from './phone-climate.js'

vi.mock('../../phone/use-phone.js', () => ({ usePhone: () => true }))

beforeEach(() => {
  vi.useFakeTimers({ now: new Date('2026-12-16T15:00:00Z'), toFake: ['Date'] })
})

afterEach(() => {
  vi.useRealTimers()
})

const leader = asLeader(fixtureSession)
const openId = climateExamples.openSurvey.summary.id
const closedId = climateExamples.closedSurvey.summary.id
const show = (node: ReactNode, at = '/me/team/climate') =>
  renderToStaticMarkup(
    <MemoryRouter initialEntries={[at]}>
      <SessionProvider session={fixtureSession}>
        <TeamScope>{node}</TeamScope>
      </SessionProvider>
    </MemoryRouter>,
  )
const results = (data: SurveyResults, at?: string) => show(<PhoneSurveyResults data={data} />, at)

const company = (data: SurveyResults): ResultGroup => {
  const [group] = data.groups
  if (!group) throw new Error('the example shows the company')
  return group
}

const withTeam = (data: SurveyResults): SurveyResults => {
  const group = company(data)
  const team = { id: 'platform', name: 'Plataforma', parentId: null }
  return {
    ...data,
    groups: [group, { ...group, key: 'platform', team, invited: 9, answered: 7, participation: 78 }],
    participation: [
      { key: 'company', team: null, invited: 52, answered: 34 },
      { key: 'platform', team, invited: 9, answered: 7 },
      {
        key: 'design',
        team: { id: 'design', name: 'Design', parentId: null },
        invited: 6,
        answered: 2,
      },
    ],
  }
}

describe('the climate of the team on the phone', () => {
  it('lists what is open with how many answered, then what closed', () => {
    const html = show(<PhoneSurveyList surveys={exampleSurveys(leader)} />)
    expect(html).toContain('Empresa toda, até 18 de dez')
    expect(html).toContain('34 de 52')
    expect(html).toContain('Empresa toda, 42 de 58 responderam')
    expect(html).toContain(`href="/me/team/climate/surveys/${openId}"`)
    expect(html.indexOf('Abertas')).toBeLessThan(html.indexOf('Fechadas'))
  })

  it('never lists a draft and explains an empty list', () => {
    const html = show(<PhoneSurveyList surveys={exampleSurveys(fixtureSession)} />)
    expect(html).not.toContain(climateExamples.draftPulse.summary.name)
    expect(html).toContain('2 pesquisas abertas, 4 no total.')
    expect(show(<PhoneSurveyList surveys={[]} />)).toContain('Nenhuma pesquisa para o seu time.')
  })

  it('shows the numbers and every question, without any name', () => {
    const html = results(exampleResults(openId, leader))
    expect(html).toContain('Resultado parcial')
    expect(html).toContain('participação')
    expect(html).toContain('eNPS')
    for (const question of climateExamples.openSurvey.questions) expect(html).toContain(question.text)
    expect(html).toContain('Os temas aparecem quando a pesquisa fecha.')
    expect(html).not.toContain('Respostas com nome')
  })

  it('shows the themes of a closed survey with how many answers each has', () => {
    const html = results(exampleResults(closedId, leader))
    expect(html).not.toContain('Resultado parcial')
    expect(html).toContain('Autonomia no dia a dia')
    expect(html).toContain('Positivo, em 14 respostas')
  })

  it('changes the group by the address and says which one is still short', () => {
    const data = withTeam(exampleResults(openId, leader))
    const html = results(data, '/me/team/climate/surveys/x?group=platform')
    expect(html).toContain('78%')
    expect(html).toContain('7 de 9')
    expect(html).toContain('Participação por grupo')
    expect(html).toContain('Faltam 3 respostas')
    expect(results(data, '/me/team/climate/surveys/x?group=unknown')).toContain('65%')
  })

  it('hides the number of a question with too few answers', () => {
    const data = exampleResults(openId, leader)
    const group = company(data)
    const html = results({
      ...data,
      groups: [{ ...group, questions: group.questions.map((question) => ({ ...question, stats: null })) }],
    })
    expect(html).toContain('Menos de 5 respostas: o número fica escondido.')
    expect(html).not.toContain('cl-bar')
  })

  it('keeps the result locked until a group has enough answers', () => {
    const data = exampleResults(openId, leader)
    const few = { ...data.survey, counts: { ...data.survey.counts, answered: 3 } }
    const html = results({ ...data, survey: few, groups: [], participation: [] })
    expect(html).toContain('O resultado ainda não aparece')
    expect(html).toContain('Faltam 2 respostas.')
    expect(html).not.toContain('eNPS')
    const closed = { ...few, status: 'closed' as const }
    expect(results({ ...data, survey: closed, groups: [], participation: [] })).toContain(
      'Nenhum grupo chegou a 5 respostas.',
    )
  })

  it('tells what the AI did and does next, each with its day', () => {
    const html = show(
      <PhonePlan
        survey={exampleSurvey(openId, leader)}
        data={exampleResults(openId, leader)}
        today="2026-12-16"
      />,
    )
    expect(html).toContain('Convidou 51 pessoas no Slack')
    expect(html).toContain('Lembra 4 pessoas que ainda não começaram')
    expect(html).toContain('17 de dez')
    expect(html).toContain('Sem Slack, a pessoa não recebe a pesquisa.')
  })

  it('opens the list and a survey in the phone frame', () => {
    for (const path of ['', `/surveys/${openId}`]) {
      const html = renderSignedIn(`/me/team/climate${path}`, fixtureSession, features)
      expect(html).toContain('data-place="inner"')
      expect(html).toContain('phn-bones')
    }
  })
})
