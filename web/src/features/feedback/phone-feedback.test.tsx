import type { ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '../../api/fetch-json.js'
import { renderSignedIn } from '../../app/test-render.js'
import { fixtureSession } from '../../session/fixture-session.js'
import { SessionProvider } from '../../session/session-context.js'
import type { FeedbackItem, Mine, OpenItem } from './api.js'
import { exampleMine } from './example.js'
import { feature } from './feature.js'
import { feedbackMessages as t } from './messages.js'
import { FeedbackView, teamReceivers } from './phone-feedback.js'
import { AdjustForm, ReadFeedback } from './phone-feedback-item.js'
import { nearOf, PeopleList, StartFeedbackForm } from './phone-feedback-start.js'
import {
  finalReaders,
  groupPeople,
  isLate,
  itemLine,
  openLine,
  originLine,
  startNotice,
} from './phone-feedback-state.js'
import { askFeedback } from './today.js'

vi.mock('../../phone/use-phone.js', () => ({ usePhone: () => true }))

beforeEach(() => {
  vi.useFakeTimers({ now: new Date('2026-12-16T15:00:00Z'), toFake: ['Date'] })
})
afterEach(() => {
  vi.useRealTimers()
})

const paula = 'p-paula'
const show = (node: ReactNode, at = '/me/feedback') =>
  renderToStaticMarkup(
    <SessionProvider session={fixtureSession}>
      <MemoryRouter initialEntries={[at]}>{node}</MemoryRouter>
    </SessionProvider>,
  )
const list = (data: Mine, at?: string) =>
  show(<FeedbackView data={data} viewerId={paula} onDecide={async () => true} />, at)
const settle = async () => undefined
const waiting = () => exampleMine().waiting as [FeedbackItem, FeedbackItem]
const count = (html: string, text: string) => html.split(text).length - 1

describe('the feedback list on the phone', () => {
  it('opens with the one that waits, and says nobody else reads it yet', () => {
    const html = list(exampleMine())
    expect(html).toContain('Só você vê, até confirmar')
    expect(html).toContain('Seu feedback para Lucas Andrade')
    expect(html).toContain('“Você trouxe os riscos do pagamento')
    expect(html).toContain('Hoje, no 1:1')
    expect(html).toContain('Confirmar e entregar')
    expect(html).toContain('href="/me/feedback/w-1/adjust"')
    expect(html).toContain('Não foi feedback')
    expect(html.indexOf('Confirmar e entregar')).toBeLessThan(html.indexOf('Recebidos'))
    expect(html).toContain('O texto chega a Lucas na hora e não dá para desfazer.')
  })

  it('lists the others that wait without their text', () => {
    const html = list(exampleMine())
    expect(count(html, 'Confirmar e entregar')).toBe(1)
    expect(html).toContain('Mais 1 espera o seu ok')
    expect(html).toContain('href="/me/feedback/w-2/adjust"')
    expect(html).not.toContain('O resumo chegou depois da reunião')
  })

  it('offers to discard a text that the person wrote', () => {
    const [first] = waiting()
    const html = list({ ...exampleMine(), waiting: [{ ...first, source: 'written' }] })
    expect(html).toContain('Descartar')
    expect(html).not.toContain('Não foi feedback')
    expect(html).toContain('O texto chega a Lucas na hora, com aviso no Slack, e não dá para desfazer.')
  })

  it('shows who gave each one, the text and the day, and keeps the list in the link', () => {
    const html = list(exampleMine())
    expect(html).toContain('De Débora Falcão')
    expect(html).toContain('10 de dez')
    expect(html).toContain('href="/me/feedback/r-2?in=received"')
    expect(html).toContain('Você pediu a Caio Prado')
    expect(html).toContain('Esperando a resposta no Slack')
    expect(html).toContain('Sobre “a migração do cadastro”')
  })

  it('shows the part of the team only to who leads', () => {
    const team = list(exampleMine(), '/me/feedback?tab=team')
    expect(team).toContain('Do meu time')
    expect(team).toContain('de Téo, na reunião')
    expect(team).toContain('de você, no 1:1')
    expect(team).toContain('Todas as pessoas')
    expect(team).not.toContain('Em andamento')
    const alone = list({ ...exampleMine(), leads: false, team: [] }, '/me/feedback?tab=team')
    expect(alone).not.toContain('Do meu time')
    expect(alone).toContain('De Débora Falcão')
  })

  it('keeps one person of the team, and ignores that choice in the other lists', () => {
    const one = list(exampleMine(), '/me/feedback?tab=team&person=p-lucas')
    expect(one).toContain('Você respondeu à escola')
    expect(one).not.toContain('A demanda chegou sem prazo')
    expect(list(exampleMine(), '/me/feedback?person=p-lucas')).toContain('De Débora Falcão')
    expect(teamReceivers(exampleMine()).map(({ name }) => name)).toEqual(['Lucas Andrade', 'Renata Prado'])
  })

  it('says what was not found, and hides the open requests during a search', () => {
    const none = list(exampleMine(), '/me/feedback?q=xyz')
    expect(none).toContain('Nenhum feedback com “xyz”.')
    expect(none).toContain('aria-label="Limpar busca"')
    expect(none).not.toContain('Em andamento')
    expect(list(exampleMine(), '/me/feedback?tab=team&person=p-lucas&q=xyz')).toContain(
      'Nenhum feedback de Lucas Andrade com “xyz”.',
    )
  })

  it('starts empty with a way to ask, only when feedback is on', () => {
    const empty = { ...exampleMine(), waiting: [], received: [], given: [], team: [], open: [] }
    const html = list(empty)
    expect(html).toContain('Você ainda não recebeu feedback')
    expect(html).toContain('href="/me/feedback/ask"')
    expect(list({ ...empty, enabled: false })).not.toContain('href="/me/feedback/ask"')
  })

  it('names an empty list without a search field', () => {
    const html = list({ ...exampleMine(), given: [] }, '/me/feedback?tab=given')
    expect(html).toContain('Você ainda não deu feedback.')
    expect(html).not.toContain('Buscar feedback')
  })
})

describe('adjusting a feedback on the phone', () => {
  it('shows the text, the clearer way and who reads the final text', () => {
    const [, forAna] = waiting()
    const html = show(<AdjustForm item={forAna} onDecide={settle} />)
    expect(html).toContain('Para Ana Reis, ontem, na reunião')
    expect(html).toContain('O resumo chegou depois da reunião, e a gente decidiu sem ele.')
    expect(html).toContain('Um jeito mais claro de dizer')
    expect(html).toContain('Usar este texto')
    expect(html).toContain(
      'A sugestão da IA só aparece para você. Ana e a liderança direta leem o texto final. O texto chega a Ana na hora e não dá para desfazer.',
    )
    expect(html).not.toContain('Voltar ao meu texto')
    expect(html).toContain('Não foi feedback')
  })

  it('edits a written text in its three parts', () => {
    const [first] = waiting()
    const sbi = { situation: 'Na entrega', behavior: 'Você avisou antes', impact: 'Ninguém esperou' }
    const html = show(
      <AdjustForm item={{ ...first, source: 'written', text: null, sbi }} onDecide={settle} />,
    )
    expect(count(html, '<textarea')).toBe(3)
    expect(html).toContain('Situação')
    expect(html).toContain('Ninguém esperou')
    expect(html).toContain('Lucas lê o texto final.')
    expect(html).not.toContain('A sugestão da IA')
  })
})

describe('reading a feedback on the phone', () => {
  const [spoken, written] = exampleMine().received as [FeedbackItem, FeedbackItem]

  it('shows the whole text, who reads it and the conversation that the person was in', () => {
    const html = show(<ReadFeedback item={spoken} tab="received" viewerId={paula} />)
    expect(html).toContain('De Débora Falcão')
    expect(html).toContain('Continue assim nas próximas visitas.')
    expect(html).toContain('Você e a sua liderança direta leem este feedback.')
    expect(html).toContain('href="/me/conversations/c-r-1"')
  })

  it('splits a written one in parts, with no conversation to open', () => {
    const html = show(<ReadFeedback item={written} tab="received" viewerId={paula} />)
    expect(html).toContain('<dt>Comportamento</dt>')
    expect(html).toContain('pela Colmeia, sobre “o lançamento”')
    expect(html).not.toContain('Ver a conversa')
  })

  it('tells who leads why they read it', () => {
    const [team] = exampleMine().team as [FeedbackItem]
    const html = show(<ReadFeedback item={team} tab="team" viewerId={paula} />)
    expect(html).toContain('Para Lucas Andrade')
    expect(html).toContain('De Téo Lins, hoje, na reunião')
    expect(html).toContain('Você lê porque é a liderança direta de Lucas Andrade.')
  })
})

describe('asking or giving on the phone', () => {
  const people = exampleMine().people
  const form = (mode: 'ask' | 'offer', personId?: string) =>
    show(
      <StartFeedbackForm
        initialMode={mode}
        people={people}
        nearIds={new Set()}
        initialPersonId={personId}
        onSent={() => undefined}
      />,
    )

  it('says who reads it before the button', () => {
    const ask = form('ask')
    expect(ask).toContain('De quem')
    expect(ask).toContain('Escolha uma pessoa')
    expect(ask.indexOf('A sua liderança também lê')).toBeLessThan(ask.indexOf('type="submit"'))
    const give = form('offer', 'p-ana')
    expect(give).toContain('Para quem')
    expect(give).toContain('Ana Reis')
    expect(give).toContain('Escrever no Slack')
  })

  it('puts the team first and finds anyone without the accents', () => {
    const near = new Set(['p-teo'])
    const html = show(<PeopleList people={people} nearIds={near} chosenId="p-ana" onPick={() => undefined} />)
    expect(html.indexOf('Do seu time')).toBeLessThan(html.indexOf('Mais pessoas'))
    expect(html.indexOf('Téo Lins')).toBeLessThan(html.indexOf('Ana Reis'))
    expect(html).toContain('aria-pressed="true"')
    const found = groupPeople(people, near, ' deb')
    expect([found.near, found.others.map(({ name }) => name)]).toEqual([[], ['Débora Falcão']])
    const alone = show(
      <PeopleList people={people} nearIds={new Set()} chosenId={null} onPick={() => undefined} />,
    )
    expect(alone).toContain('Todas as pessoas')
    expect(alone).not.toContain('Mais pessoas')
  })

  it('knows only the direct leader of who does not lead', async () => {
    const leaderId = '00000000-0000-4000-8000-aaaa00000001'
    const session = { ...fixtureSession, leads: false, person: { ...fixtureSession.person, leaderId } }
    expect([...(await nearOf(session, new AbortController().signal))]).toEqual([leaderId])
  })

  it('reports what happened with the message', () => {
    const debora = { id: 'p-debora', name: 'Débora Falcão' }
    const me = { id: paula, name: 'Paula Nunes' }
    const asked = (status: OpenItem['status']) => ({
      open: [{ id: 'o', giver: debora, receiver: me, topic: null, status }],
    })
    const given = (status: OpenItem['status']) => ({
      open: [{ id: 'o', giver: me, receiver: debora, topic: null, status }],
    })
    expect(startNotice(asked('asked'), 'ask', debora, paula)).toEqual({
      tone: 'ok',
      text: 'Pedido enviado. A IA fala com Débora no Slack.',
    })
    expect(startNotice(asked('pending'), 'ask', debora, paula).text).toContain('Pedido guardado.')
    expect(startNotice(asked('unreachable'), 'ask', debora, paula)).toEqual({
      tone: 'warn',
      text: 'Débora não está no Slack. O pedido não chegou.',
    })
    expect(startNotice(given('asked'), 'offer', debora, paula).text).toBe('A IA vai chamar você no Slack.')
    expect(startNotice(given('unreachable'), 'offer', debora, paula).tone).toBe('warn')
  })
})

describe('the lines of the phone', () => {
  it('names the other side of each list', () => {
    const [given] = exampleMine().given as [FeedbackItem]
    expect(itemLine(given, 'given', paula).title).toBe('Para Renata Prado')
    expect(itemLine(given, 'team', paula)).toMatchObject({ title: 'Renata Prado', from: 'de você, no 1:1' })
    expect(originLine(given, 'team', paula)).toBe('De você, 11 de dez, no 1:1')
  })

  it('warns when a request did not reach the person', () => {
    const [open] = exampleMine().open as [OpenItem]
    expect(openLine({ ...open, status: 'unreachable', topic: null }, paula)).toMatchObject({
      status: 'warn',
      detail: 'A pessoa não está no Slack',
      topic: null,
    })
    expect(openLine(open, 'p-caio').title).toBe('Você vai dar a Paula Nunes')
  })

  it('tells a decided feedback from a failure', () => {
    expect(isLate(new ApiError(409, 'too_late'))).toBe(true)
    expect(isLate(new ApiError(500, 'down'))).toBe(false)
    const [forLucas, forAna] = waiting()
    expect(finalReaders(forLucas)).toBe('Lucas lê o texto final.')
    expect(finalReaders(forAna)).toBe('Ana e a liderança direta leem o texto final.')
  })
})

describe('the way in', () => {
  it('opens each screen in the phone frame', () => {
    for (const [path, title] of [
      ['/me/feedback', t.title],
      ['/me/feedback/ask', t.title],
      ['/me/feedback/give', t.title],
      ['/me/feedback/w-2/adjust', t.phone.adjust],
    ] as const) {
      const html = renderSignedIn(path, fixtureSession, [feature])
      expect(html).toContain('data-place="inner"')
      expect(html).toContain(title)
      expect(html).toContain(t.loading)
      expect(html).not.toContain('fb-body')
    }
  })

  it('goes straight to the form from the ask menu', () => {
    expect(askFeedback.useTarget()).toEqual({ to: '/me/feedback/ask', detail: t.today.askDetail })
  })
})
