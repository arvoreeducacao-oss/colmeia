import { describe, expect, it } from 'vitest'
import type { JourneyContent, OwnJourney } from './journeys-api.js'
import { arrivalItems, checkinItems, greetingOf } from './today.js'

const start = '2026-12-14'
const today = '2026-12-16'

const content = (lessonId: string, patch: Partial<JourneyContent> = {}): JourneyContent => ({
  trackId: 'onboarding',
  trackTitle: 'Onboarding',
  lessonId,
  title: lessonId,
  kind: 'video',
  minutes: 14,
  day: 1,
  required: true,
  opensOn: null,
  state: 'open',
  completedOn: null,
  ...patch,
})

const own: OwnJourney = {
  name: 'Nina Prates',
  leader: 'Rita Moura',
  startDate: start,
  phase: 'first_days',
  contents: [
    content('welcome', { state: 'done', completedOn: today }),
    content('guide'),
    content('leaders', { state: 'now' }),
    content('areas', { state: 'locked', opensOn: '2026-12-18' }),
  ],
  conversations: [],
  agenda: [
    {
      key: 'talk',
      title: 'Conversa com a liderança',
      startsAt: `${today}T17:00:00.000Z`,
      host: 'Rita Moura',
    },
    { key: 'coffee', title: 'Café com o time', startsAt: '2026-12-18T19:00:00.000Z', host: null },
  ],
}

const inSection = (journey: OwnJourney, section?: string) =>
  arrivalItems(journey, today).filter((item) => item.section === section)

describe('the first days in Hoje', () => {
  it('greets by the day the person is in, only while the first days last', () => {
    expect(greetingOf(own, today)).toEqual({ text: 'Oi, Nina. Este é o seu ', strong: 'terceiro dia' })
    expect(greetingOf({ ...own, phase: 'before', startDate: '2026-12-21' }, today)).toEqual({
      text: 'Oi, Nina. Falta pouco para você chegar',
      strong: '',
    })
    expect(greetingOf({ ...own, phase: 'ninety_days', startDate: '2026-11-20' }, today)).toBeNull()
    expect(greetingOf({ ...own, phase: null }, today)).toBeNull()
  })

  it('lists what is open to see, the next one first, without what was seen or is still closed', () => {
    const toSee = inSection(own, 'to_see')
    expect(toSee.map(({ title }) => title)).toEqual(['leaders', 'guide'])
    expect(toSee[0]).toMatchObject({
      detail: 'Vídeo, 14 min',
      to: '/me/tracks/onboarding/lessons/leaders',
    })
  })

  it('has only the meetings of the day, with no address to open', () => {
    const [meeting, ...others] = inSection(own, 'agenda')
    expect(others).toEqual([])
    expect(meeting).toMatchObject({
      title: 'Conversa com a liderança',
      detail: 'com Rita Moura',
      at: { label: '14:00' },
    })
    expect(meeting?.to).toBeUndefined()
  })

  it('leads to the journey and stands for the tracks it lists', () => {
    expect(inSection(own)).toMatchObject([
      {
        title: 'Minha jornada',
        detail: '1 de 4 conteúdos vistos',
        to: '/me/journey',
        covers: ['track-onboarding'],
      },
    ])
    const later: OwnJourney = { ...own, phase: 'ninety_days', startDate: '2026-11-20' }
    expect(inSection(later)[0]?.detail).toBe('Dia 27 dos seus 90, 1 de 4 conteúdos vistos')
    expect(inSection({ ...own, contents: [] })[0]?.detail).toBe('O que você recebeu e o que ainda vem')
    expect(arrivalItems({ ...own, phase: null }, today)).toEqual([])
  })

  it('puts the check-in in front, with how many questions it has and nothing of what it asks', () => {
    const [item] = checkinItems({
      checkins: [{ requestId: 'request', key: 'week', name: 'Check-in da primeira semana' }],
      questions: [
        { key: 'a', kind: 'scale', text: 'Como foi a semana?' },
        { key: 'b', kind: 'open', text: 'O que faltou?' },
      ],
    })
    expect(item).toMatchObject({
      to: '/me/journey/checkin/request/week',
      first: true,
      lead: { title: 'Check-in da primeira semana', text: '2 perguntas.', action: 'Responder' },
    })
    expect(JSON.stringify(item)).not.toContain('Como foi a semana?')
  })
})
