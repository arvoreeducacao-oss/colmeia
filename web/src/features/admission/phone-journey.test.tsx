import type { ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import { exampleProfileData } from '../../../../src/profile/fixtures.js'
import { loadProfile, type Profile } from '../../../../src/profile/profile.js'
import { inMemoryProfileSource } from '../../../../src/profile/source.js'
import { features } from '../../app/features.js'
import { renderSignedIn } from '../../app/test-render.js'
import { fixtureSession } from '../../session/fixture-session.js'
import type { JourneyView } from './api.js'
import type { JourneyContent, OwnJourney } from './journeys-api.js'
import { checkinRoute, JourneyParts, PhoneCheckinForm } from './phone-journey.js'

vi.mock('../../phone/use-phone.js', () => ({ usePhone: () => true }))

const today = '2026-12-16'
const show = (node: ReactNode) => renderToStaticMarkup(<MemoryRouter>{node}</MemoryRouter>)
const words = (html: string) => html.replace(/<[^>]+>/g, '|').replace(/\|+/g, '|')

const content = (lessonId: string, patch: Partial<JourneyContent> = {}): JourneyContent => ({
  trackId: 'welcome',
  trackTitle: 'Boas-vindas',
  lessonId,
  title: `Conteúdo ${lessonId}`,
  kind: 'video',
  minutes: 6,
  day: null,
  required: true,
  state: 'open',
  opensOn: null,
  completedOn: null,
  ...patch,
})

const arriving: OwnJourney = {
  name: 'Nina Castro',
  leader: 'Rita Sales',
  startDate: '2026-12-14',
  phase: 'first_days',
  contents: [
    content('a', { state: 'done', completedOn: '2026-12-14' }),
    content('b', { state: 'now' }),
    content('c', { state: 'locked', opensOn: '2026-12-18' }),
    content('d', { state: 'locked', opensOn: '2026-12-23' }),
  ],
  conversations: [{ day: 45, dueOn: '2027-01-27', answered: false }],
  agenda: [{ key: 'm', title: 'Café com o time', startsAt: '2026-12-16T19:00:00.000Z', host: 'Rita Sales' }],
}

const checkin = { requestId: 'request 1', key: 'week', name: 'Check-in da primeira semana' }
const questions: JourneyView['questions'] = [
  { key: 'feeling', kind: 'scale', text: 'Como você está se sentindo neste começo?' },
  { key: 'help', kind: 'open', text: 'O que ajudaria você agora?' },
]
const nothing: JourneyView = { messages: [], checkins: [], questions }

async function profile(): Promise<Profile> {
  const found = await loadProfile({
    source: inMemoryProfileSource(exampleProfileData),
    viewer: { personId: fixtureSession.person.id, roles: ['employee'] },
    personId: fixtureSession.person.id,
    today,
  })
  if (!found) throw new Error('missing example profile')
  return found
}

describe('my journey on the phone', () => {
  it('puts the check-in first and splits the first days by when each content opens', () => {
    const html = show(
      <JourneyParts journey={{ ...nothing, checkins: [checkin] }} own={arriving} today={today} />,
    )
    const line = words(html)
    expect(line).toContain('Oi, Nina. Este é o seu terceiro dia|Você já viu 1 de 4 conteúdos')
    expect(line).toContain('Espera você|Check-in da primeira semana|2 perguntas.|Responder')
    expect(html).toContain(`href="${checkinRoute(checkin)}"`)
    expect(line).toContain('Hoje|Conteúdo b')
    expect(line).toContain('Conteúdo c|Vídeo, 6 min, abre em 18 de dezembro')
    expect(line).toContain('Com você e com Rita, pelo Slack, 27 de janeiro')
    expect(line).toContain('O que você já viu|1|Conteúdo a|Vídeo, 6 min, visto em 14 de dezembro')
    expect(line).toContain('Café com o time')
  })

  it('links only what is open', () => {
    const html = show(<JourneyParts journey={nothing} own={arriving} today={today} />)
    expect(html.match(/<a class="phn-row"/g)).toHaveLength(2)
  })

  it('turns into time at the company, what is pending and the story after the first days', async () => {
    const own: OwnJourney = {
      ...arriving,
      phase: null,
      startDate: null,
      agenda: [],
      conversations: [],
      contents: ['a', 'b', 'c', 'd'].map((id) => content(id, { state: 'done', completedOn: '2026-03-10' })),
    }
    const html = show(
      <JourneyParts
        journey={{
          ...nothing,
          messages: [{ key: 'm', name: 'Boas-vindas', sentAt: '2026-03-01T12:00:00Z', text: 'Oi, Nina!' }],
        }}
        own={own}
        today={today}
        profile={await profile()}
        pending={[{ id: 'security', title: 'Segurança', detail: '2 de 28 lições feitas' }]}
      />,
    )
    const line = words(html)
    expect(line).toMatch(/\d anos?[^|]* de casa\|Desde /)
    expect(line).toContain('Você viu os 4 conteúdos da entrada.')
    expect(line).toContain('Com você agora|1|Segurança|2 de 28 lições feitas')
    expect(line).toContain('Ver os 4')
    expect(html).not.toContain('Conteúdo d')
    expect(line).toContain('O que você recebeu|1|Boas-vindas|1 de março de 2026')
    expect(html).not.toContain('Oi, Nina!')
    expect(line).toContain('A sua história')
  })

  it('explains an empty journey', () => {
    expect(show(<JourneyParts journey={nothing} today={today} />)).toContain('Nada por aqui ainda')
  })

  it('asks the check-in on its own screen and waits for every scale', () => {
    const html = show(<PhoneCheckinForm checkin={checkin} questions={questions} onSent={() => {}} />)
    expect(html.match(/role="radio"/g)).toHaveLength(5)
    expect(html).toContain('aria-label="1, nada"')
    expect(html).toContain('aria-label="5, muito"')
    expect(html).toContain('Sua liderança não vê as respostas')
    expect(html).toMatch(/<button[^>]*type="submit"[^>]*disabled/)
  })

  it('opens in the phone frame', () => {
    const html = renderSignedIn('/me/journey', fixtureSession, features)
    expect(html).toContain('phn-bar')
    expect(html).toContain('Carregando a sua jornada')
    expect(renderSignedIn('/me/journey/checkin/a/b', fixtureSession, features)).toContain('Check-in')
  })
})
