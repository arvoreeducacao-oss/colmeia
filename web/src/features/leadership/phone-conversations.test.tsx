import type { ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { features } from '../../app/features.js'
import { renderSignedIn } from '../../app/test-render.js'
import { fixtureSession } from '../../session/fixture-session.js'
import type { Conversation, Mine } from './api.js'
import { ConversationList, ConversationView, LeadershipRows, spokenDay } from './phone-conversations.js'

vi.mock('../../phone/use-phone.js', () => ({ usePhone: () => true }))

const now = new Date('2026-12-16T15:00:00Z')

beforeEach(() => {
  vi.useFakeTimers({ now, toFake: ['Date'] })
})

afterEach(() => {
  vi.useRealTimers()
})

const show = (node: ReactNode) => renderToStaticMarkup(<MemoryRouter>{node}</MemoryRouter>)
const words = (html: string) => html.replace(/<[^>]+>/g, '|').replace(/\|+/g, '|')

const me = { id: 'me', name: 'Joana Prado', preferredName: null }
const leader = { id: 'rita', name: 'Rita Sales', preferredName: null }

const item: Mine['conversations'][number] = {
  id: 'talk 1',
  kind: 'one_on_one',
  heldAt: '2026-12-15T17:00:00.000Z',
  minutes: 31,
  role: 'led',
  with: [leader],
  score: 8,
}

const mine = (conversations: Mine['conversations']): Mine => ({
  period: { key: '15d', from: '2026-12-01', to: '2026-12-16', days: 15 },
  conversations,
})

const conversation: Conversation = {
  id: 'talk 1',
  channel: 'meeting',
  kind: 'one_on_one',
  heldAt: item.heldAt,
  minutes: 31,
  link: 'https://example.com/recording',
  leader,
  person: me,
  participants: [leader, me],
  rubricVersion: 2,
  score: 8,
  criteria: [
    { key: 'result', name: 'Falou de resultado', detail: null, met: true, at: 300, note: null },
    {
      key: 'topics',
      name: 'Liderado trouxe pauta',
      detail: null,
      met: false,
      at: null,
      note: 'A conversa terminou sem pauta.',
    },
  ],
  agreements: ['Revisar o plano de integração até sexta.'],
  feedbacks: [
    {
      id: 'f1',
      giver: leader,
      receiver: me,
      at: 402,
      quote: 'Você precisa mostrar o desenho antes.',
      criteria: [
        { key: 'fact', name: 'Fato observado', detail: 'Diz o que aconteceu', met: true },
        { key: 'example', name: 'Exemplo concreto', detail: 'Diz quando e onde', met: false },
      ],
      suggestion: 'Na próxima, mostra na segunda?',
    },
  ],
}

describe('my conversations on the phone', () => {
  it('speaks the day the way a person says it', () => {
    expect(spokenDay('2026-12-16T12:00:00.000Z', now)).toBe('hoje')
    expect(spokenDay('2026-12-15T17:00:00.000Z', now)).toBe('ontem')
    expect(spokenDay('2026-12-14T13:00:00.000Z', now)).toBe('segunda')
    expect(spokenDay('2026-12-03T14:00:00.000Z', now)).toBe('3 de dez')
  })

  it('lists each conversation with the day, the length and the score', () => {
    const html = show(<ConversationList data={mine([item, { ...item, id: 'b', score: null }])} now={now} />)
    expect(words(html)).toContain('1:1 com Rita Sales|ontem, 14:00, 31 min, sua liderança|8,0')
    expect(html).toContain('sem nota')
    expect(html).toContain('href="/me/conversations/talk%201"')
    expect(html).toContain('Só quem estava na conversa vê o que a régua achou nela.')
  })

  it('says when there is no conversation in the period', () => {
    expect(show(<ConversationList data={mine([])} />)).toContain('Nenhuma conversa no período')
  })

  it('leads to the leadership only who has something to see there', () => {
    expect(show(<LeadershipRows leads={false} count={0} away={false} />)).toBe('')
    const html = show(<LeadershipRows leads count={2} away />)
    expect(html).toContain('href="/me/leadership"')
    expect(html).toContain('Ver as 2 lideranças que você acompanha')
    expect(html).toContain('Ver em Gente e DP')
  })

  it('shows what was agreed, the feedback and the rubric, with the recording in the bar', () => {
    const html = show(<ConversationView conversation={conversation} viewerId="me" now={now} />)
    expect(html).toContain('Ontem, 14:00, 31 min, você e Rita')
    expect(html).toContain('Revisar o plano de integração até sexta.')
    expect(html).toContain(
      'De Rita para você, minuto 06:42. Cumpriu: fato observado. Faltou: exemplo concreto.',
    )
    expect(html).toContain('Jeito melhor, pela IA')
    expect(html).toContain('aria-label="O que a régua olha num feedback"')
    expect(html).toContain('aria-label="não cumpriu"')
    expect(html).toContain('A conversa terminou sem pauta.')
    expect(html).toContain('href="https://example.com/recording"')
  })

  it('says so when nothing was agreed and the rubric did not run', () => {
    const html = show(
      <ConversationView
        conversation={{
          ...conversation,
          agreements: [],
          feedbacks: [],
          criteria: [],
          score: null,
          rubricVersion: null,
          link: null,
        }}
        viewerId="me"
        now={now}
      />,
    )
    expect(html).toContain('A conversa terminou sem combinado.')
    expect(html).toContain('Esta conversa não passou pela régua.')
    expect(html).not.toContain('Feedbacks na conversa')
    expect(html).not.toContain('phn-glass')
  })

  it('opens in the phone frame', () => {
    const list = renderSignedIn('/me/conversations', fixtureSession, features)
    expect(list).toContain('phn-bar')
    expect(list).toContain('Carregando suas conversas')
    expect(list).not.toContain('ld-body')
    expect(renderSignedIn('/me/conversations/abc', fixtureSession, features)).toContain(
      'Carregando a conversa',
    )
  })
})
