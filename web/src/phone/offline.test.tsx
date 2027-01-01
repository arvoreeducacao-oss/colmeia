import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Button } from '../ui/button.js'
import { HoldContext, HoldNote } from '../ui/hold.js'
import { phoneMessages } from './messages.js'
import { OfflineBand, offlineLine } from './offline.js'
import { PhoneNotOpened } from './opening.js'
import { PhoneTrouble } from './trouble.js'

const network = vi.hoisted(() => ({ offline: false }))
vi.mock('../api/network.js', async (original) => ({
  ...(await original<typeof import('../api/network.js')>()),
  useOffline: () => network.offline,
}))

afterEach(() => {
  network.offline = false
})

const trouble = {
  title: 'Não abriu',
  text: 'Algo falhou.',
  retry: 'Tentar de novo',
  onRetry: () => undefined,
}

describe('without internet on the phone', () => {
  it('says when the screen was last loaded', () => {
    const at = new Date(2026, 11, 16, 9, 38).getTime()
    expect(offlineLine(at)).toMatch(/^Sem internet\. Atualizado às 0?9:38\.$/)
    expect(offlineLine(null)).toBe('Sem internet.')
  })

  it('shows the strip only while the connection is down', () => {
    expect(renderToStaticMarkup(<OfflineBand />)).not.toContain('Sem internet')
    network.offline = true
    expect(renderToStaticMarkup(<OfflineBand />)).toContain('Sem internet')
  })

  it('turns a failure into the lack of internet', () => {
    expect(renderToStaticMarkup(<PhoneTrouble {...trouble} />)).toContain('Não abriu')
    network.offline = true
    const html = renderToStaticMarkup(<PhoneTrouble {...trouble} />)
    expect(html).toContain('A tela abre assim que a conexão voltar.')
    expect(html).not.toContain('Não abriu')
    expect(html).toContain('Tentar de novo')
  })

  it('keeps the title of the start when it does not open', () => {
    expect(renderToStaticMarkup(<PhoneNotOpened pathname="/" {...trouble} />)).toContain('<h1>Hoje</h1>')
    expect(renderToStaticMarkup(<PhoneNotOpened pathname="/me/data" {...trouble} />)).not.toContain('<h1>')
  })

  it('holds only what sends and says why', () => {
    const buttons = (
      <>
        <HoldNote />
        <Button sends>Aprovar</Button>
        <Button>Fechar</Button>
      </>
    )
    expect(renderToStaticMarkup(buttons)).not.toContain('disabled')
    const held = renderToStaticMarkup(
      <HoldContext.Provider value={phoneMessages.offline.hold}>{buttons}</HoldContext.Provider>,
    )
    expect(held).toContain('Tudo continua aqui até a conexão voltar.')
    expect(held.match(/disabled=""/g)).toHaveLength(1)
    expect(held).toMatch(/disabled="">Aprovar/)
  })

  it('keeps what is already disabled as it was', () => {
    expect(renderToStaticMarkup(<Button disabled>Enviar</Button>)).toContain('disabled=""')
  })
})
