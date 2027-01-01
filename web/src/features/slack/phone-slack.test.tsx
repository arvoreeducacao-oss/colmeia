import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import { features } from '../../app/features.js'
import { renderSignedIn } from '../../app/test-render.js'
import { fixtureSession } from '../../session/fixture-session.js'
import type { SlackConnection } from './api.js'
import { PhoneSlackView } from './phone-slack.js'

vi.mock('../../phone/use-phone.js', () => ({ usePhone: () => true }))

const connected: SlackConnection = {
  available: true,
  connected: true,
  connectedAt: '2026-12-04T13:00:00.000Z',
  scopes: [],
}

const show = (connection: Partial<SlackConnection>) =>
  renderToStaticMarkup(
    <MemoryRouter>
      <PhoneSlackView
        connection={{ ...connected, ...connection }}
        email="aurora.lins@example.com"
        onConnect={() => undefined}
        onDisconnected={() => undefined}
      />
    </MemoryRouter>,
  )

describe('my slack on the phone', () => {
  it('opens with the account, since when it is connected and the way out', () => {
    const html = show({})
    expect(html).toContain('aurora.lins@example.com')
    expect(html).toContain('Conectado desde 4 de dezembro de 2026')
    expect(html).toContain('Desconectar')
    expect(html).not.toContain('Conectar meu Slack')
  })

  it('offers to connect and hides the account while it is not connected', () => {
    const html = show({ connected: false, connectedAt: null })
    expect(html).toContain('Conectar meu Slack')
    expect(html).not.toContain('aurora.lins@example.com')
  })

  it('has no button when the connection is not turned on', () => {
    const html = show({ available: false, connected: false })
    expect(html).toContain('A conexão com o Slack ainda não está ligada')
    expect(html).not.toContain('<button')
  })

  it('says in every state what is read, what comes out and what never shows', () => {
    for (const state of [{}, { connected: false }, { available: false }]) {
      const html = show(state)
      for (const title of ['O que a Colmeia lê', 'O que sai dessa leitura', 'O que nunca aparece']) {
        expect(html).toContain(title)
      }
    }
  })

  it('opens in the phone frame with what is read already written', () => {
    const html = renderSignedIn('/me/slack', fixtureSession, features)
    expect(html).toContain('phn-bones')
    expect(html).toContain('O que a Colmeia lê')
  })
})
