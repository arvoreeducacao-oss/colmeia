import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import { features } from '../../app/features.js'
import { renderSignedIn } from '../../app/test-render.js'
import { fixtureSession } from '../../session/fixture-session.js'
import { exampleAsk, exampleOwnExit } from './example.js'
import { feature } from './feature.js'
import { PhoneExitForm, PhoneExitSent } from './phone-exit.js'

vi.mock('../../phone/use-phone.js', () => ({ usePhone: () => true }))

const nothing = async () => undefined

const sent = (ask: typeof exampleAsk) =>
  renderToStaticMarkup(
    <MemoryRouter>
      <PhoneExitSent ask={ask} cancel={nothing} onCancelled={() => undefined} />
    </MemoryRouter>,
  )

describe('asking to leave on the phone', () => {
  it('says who reads it before the first field and starts with the suggested day', () => {
    const html = renderToStaticMarkup(
      <PhoneExitForm exit={exampleOwnExit()} send={nothing} onSent={() => undefined} />,
    )
    expect(html.indexOf('A sua liderança só fica sabendo depois')).toBeLessThan(html.indexOf('Último dia'))
    expect(html).toContain('10/02/2027')
    expect(html).toContain('Escolha o motivo')
    expect(html).toContain('value="lara.pires@example.org"')
    expect(html).not.toContain('role="alertdialog"')
  })

  it('shows what was sent and lets the person change their mind while it waits', () => {
    const html = sent(exampleAsk)
    expect(html).toContain('O seu pedido está com o time de Gente e o DP')
    expect(html).toContain('10 de fevereiro de 2027')
    expect(html).toContain('Recebi uma proposta para liderar um time.')
    expect(html).toContain('Cancelar o pedido')
  })

  it('has nothing to cancel after the people team accepts it', () => {
    const html = sent({ ...exampleAsk, state: 'accepted', canCancel: false })
    expect(html).toContain('O time de Gente aceitou o seu pedido')
    expect(html).not.toContain('Cancelar o pedido')
  })

  it('never shows up in Today nor in the sheet of things to ask', () => {
    expect(feature.today).toBeUndefined()
    expect(feature.ask).toBeUndefined()
    expect(feature.nav).toBeUndefined()
  })

  it('opens the form and the request in the phone frame', () => {
    expect(renderSignedIn('/me/exit/new', fixtureSession, features)).toContain('Pedir para sair da empresa')
    expect(renderSignedIn('/me/exit', fixtureSession, features)).toContain('Saída da empresa')
  })
})
