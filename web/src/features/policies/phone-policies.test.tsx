import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import { features } from '../../app/features.js'
import { renderSignedIn } from '../../app/test-render.js'
import { fixtureSession } from '../../session/fixture-session.js'
import type { ReadablePolicy } from './api.js'
import { exampleAnswer, exampleReadable } from './example.js'
import { type Exchange, PolicyList, PolicyReading, PolicyThread } from './phone-policies.js'

vi.mock('../../phone/use-phone.js', () => ({ usePhone: () => true }))

const policies = exampleReadable()
const travel = policies.find(({ id }) => id === 'example-travel') as ReadablePolicy

const list = (shown: readonly ReadablePolicy[]) =>
  renderToStaticMarkup(
    <MemoryRouter>
      <PolicyList policies={shown} onSend={() => undefined} />
    </MemoryRouter>,
  )

const thread = (...exchanges: Exchange[]) =>
  renderToStaticMarkup(
    <MemoryRouter>
      <PolicyThread exchanges={exchanges} onSend={() => undefined} onRetry={() => undefined} />
    </MemoryRouter>,
  )

const asked = (question: string, reply: Exchange['reply'] = exampleAnswer(question)): Exchange => ({
  id: 0,
  question,
  reply,
})

describe('rules and policies on the phone', () => {
  it('opens with the question and the policies with the day of each one', () => {
    const html = list(policies)
    expect(html.indexOf('aria-label="Sua dúvida"')).toBeLessThan(html.indexOf('Políticas que você pode ler'))
    expect(html).toContain('href="/me/policies?policy=example-travel"')
    expect(html.match(/Atualizada em /g)).toHaveLength(policies.length)
  })

  it('marks what only the leaders read', () => {
    expect(list([{ ...travel, audience: 'leaders' }])).toContain(', só lideranças')
    expect(list([travel])).not.toContain('só lideranças')
  })

  it('answers with the sections it came from', () => {
    const html = thread(asked('Posso pedir reembolso de táxi?'))
    expect(html).toContain('Resposta da IA')
    expect(html).toContain('De onde veio')
    expect(html).toContain('href="/me/policies?policy=example-travel&amp;section=Reembolso"')
  })

  it('says when the text does not answer and shows no source', () => {
    const html = thread(asked('Tem auxílio creche?'))
    expect(html).toContain('Sem resposta no texto')
    expect(html).not.toContain('De onde veio')
  })

  it('offers to ask again after a failure and holds the next question while it waits', () => {
    expect(thread(asked('Tem auxílio creche?', 'failed'))).toContain('Tentar de novo')
    const waiting = thread(asked('Tem auxílio creche?', 'waiting'))
    expect(waiting).toContain('Procurando nas políticas')
    expect(waiting).toMatch(/<button[^>]*disabled=""[^>]*aria-label="Perguntar"/)
  })

  it('shows the whole text with the version and an address for each section', () => {
    const html = renderToStaticMarkup(
      <MemoryRouter>
        <PolicyReading policy={travel} section="Reembolso" />
      </MemoryRouter>,
    )
    expect(html).toContain(`versão ${travel.version}`)
    expect(html).toContain('id="policy-example-travel-reembolso"')
    expect(html).toContain('<h2>Hospedagem</h2>')
    expect(html).not.toContain('<h2>Introdução</h2>')
  })

  it('opens in the phone frame', () => {
    expect(renderSignedIn('/me/policies', fixtureSession, features)).toContain('phn-bones')
  })
})
