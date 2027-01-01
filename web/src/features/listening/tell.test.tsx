import type { ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { createMemoryRouter, MemoryRouter, RouterProvider } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { features } from '../../app/features.js'
import {
  followRoute,
  leavesNoTrace,
  openedPath,
  publicPages,
  tellRoute,
  unmaskAddress,
} from '../../app/no-trace.js'
import { noTraceRoutes } from '../../app/routes.js'
import { renderSignedIn } from '../../app/test-render.js'
import { OpenFrame } from '../../phone/open-frame.js'
import { fixtureSession } from '../../session/fixture-session.js'
import { CodesForm, Conversation, codesFrom } from './follow-page.js'
import { addToReport, loadReaders, openReport, sendReport, TellError } from './tell-api.js'
import { KeepCodes, TellForm } from './tell-page.js'

vi.mock('../../phone/use-phone.js', () => ({ usePhone: () => true }))

const codes = { protocol: 'W3PE-8HUS', key: 'AAAA-BBBB-CCCC-DDDD' }
const readers = [
  { id: 'r1', name: 'Marta Quintela' },
  { id: 'r2', name: 'Teresa Vasconcelos' },
]
const report = {
  protocol: codes.protocol,
  status: 'in_review' as const,
  receivedOn: '2026-12-14',
  content: 'Uma pessoa foi interrompida várias vezes.',
  messages: [{ author: 'recipient' as const, text: 'Em que dia foi?', at: '2026-12-15T13:00:00Z' }],
}
const nothing = () => undefined
const draw = (page: ReactNode) => renderToStaticMarkup(<MemoryRouter>{page}</MemoryRouter>)
const answering = (body: unknown, status = 200) =>
  vi.fn<typeof fetch>(async () => new Response(JSON.stringify(body), { status }))

const form = (over: Partial<Parameters<typeof TellForm>[0]> = {}) =>
  draw(
    <TellForm
      readers={readers}
      text=""
      hidden={[]}
      busy={false}
      error={null}
      onText={nothing}
      onHidden={nothing}
      onSend={nothing}
      {...over}
    />,
  )

describe('what leaves the phone when someone tells something', () => {
  it('carries no cookie and no address of origin', async () => {
    const fetcher = answering({ recipients: readers })
    expect(await loadReaders(undefined, fetcher)).toEqual(readers)
    await sendReport('Algo aconteceu.', ['r1'], answering(codes, 201))
    for (const [path, init] of fetcher.mock.calls) {
      expect(path).toBe('/public/listening')
      expect(init).toMatchObject({ credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store' })
    }
  })

  it('sends the text and who must not read it, and the codes only in the body', async () => {
    const sent = answering(codes, 201)
    expect(await sendReport('Algo & mais.', ['r1', 'r2'], sent)).toEqual(codes)
    expect(String(sent.mock.calls[0]?.[1]?.body)).toBe('text=Algo+%26+mais.&exclude=r1&exclude=r2')
    const opened = answering(report)
    await openReport(codes, opened)
    await addToReport(codes, 'Foi na terça.', opened)
    expect(opened.mock.calls.map(([path]) => path)).toEqual([
      '/public/listening/follow',
      '/public/listening/follow/messages',
    ])
    expect(String(opened.mock.calls[1]?.[1]?.body)).toContain('text=Foi+na+ter%C3%A7a.')
  })

  it('tells a wrong code from a failure', async () => {
    const wrong = openReport(codes, answering({ error: 'not_found' }, 404))
    await expect(wrong).rejects.toMatchObject({ code: 'not_found' })
    const broken = openReport(codes, async () => new Response('<h1>502</h1>', { status: 502 }))
    await expect(broken).rejects.toBeInstanceOf(TellError)
    await expect(broken).rejects.toMatchObject({ code: null })
  })
})

describe('the screens that leave no trace', () => {
  it('are only the two of the person who tells', () => {
    expect([tellRoute, `${followRoute}/`, '/listening/new'].map(leavesNoTrace)).toEqual([true, true, true])
    expect(['/listening', '/listening/reports/1', '/listening/recovery', '/me'].some(leavesNoTrace)).toBe(
      false,
    )
  })

  it('are known by the page behind the address, until the person leaves', () => {
    const location = { pathname: '/me' }
    const state = { idx: 2, masked: { pathname: tellRoute, search: '', hash: '' } }
    expect(openedPath({ location })).toBe('/me')
    expect(openedPath({ location, history: { state: { idx: 2 } } })).toBe('/me')
    expect(openedPath({ location, history: { state } })).toBe(tellRoute)
    const replaceState = vi.fn()
    unmaskAddress({ state, replaceState })
    expect(replaceState).toHaveBeenCalledExactlyOnceWith({ idx: 2, masked: undefined }, '')
    unmaskAddress({ state: { idx: 2 }, replaceState })
    expect(replaceState).toHaveBeenCalledOnce()
  })

  it('open without the session, and any other address loads the page again', async () => {
    const routes = noTraceRoutes(features)
    expect(routes.map(({ path }) => path)).toEqual([tellRoute, followRoute, ...Object.keys(publicPages), '*'])
    const loader = routes.at(-1)?.loader as (args: { request: Request }) => Response
    const response = loader({ request: new Request('https://people.example.com/me?a=1') })
    expect(response.headers.get('location')).toBe('/me?a=1')
    expect(response.headers.get('x-remix-reload-document')).toBe('true')
  })

  it('give the app that holds the page no name to keep', () => {
    const router = createMemoryRouter([
      {
        path: '/',
        element: (
          <OpenFrame title="Canal de escuta" closes onBack={nothing}>
            <p>Relato</p>
          </OpenFrame>
        ),
      },
    ])
    const html = renderToStaticMarkup(<RouterProvider router={router} />)
    expect(html).not.toContain('<h1')
    expect(html).toContain('<h2 class="phn-bar-title">Canal de escuta</h2>')
    expect(html).toContain('aria-label="Fechar"')
  })

  it('have one line in the account, the same for everyone', () => {
    const line = '<p class="phn-own-tell"><a href="/me"'
    for (const roles of [
      ['employee'],
      ['employee', 'people_team'],
      ['employee', 'listening_recipient'],
    ] as const)
      expect(renderSignedIn('/me', { ...fixtureSession, roles: [...roles] }, features)).toContain(line)
  })
})

describe('telling something', () => {
  it('says who reads it and that the page keeps nobody', () => {
    const html = form()
    expect(html).toContain('Só Marta Quintela e Teresa Vasconcelos leem os relatos.')
    expect(html).toContain('Esta página não pede login e não guarda quem você é.')
    expect(html).toContain('Marta Quintela não deve ler')
    expect(html).toContain('<a href="/me"')
    expect(html).not.toMatch(/\/listening\/|\/view\//)
    expect(html).toMatch(/<button type="submit"[^>]*disabled=""[^>]*>Enviar relato/)
  })

  it('waits for the text and for one person who may read it', () => {
    expect(form({ text: 'Algo aconteceu.' })).not.toMatch(/<button type="submit"[^>]*disabled/)
    const nobody = form({ text: 'Algo aconteceu.', hidden: ['r1', 'r2'] })
    expect(nobody).toContain('Deixe pelo menos uma pessoa para ler o relato.')
    expect(nobody).toMatch(/<button type="submit"[^>]*disabled/)
  })

  it('does not ask who must not read it when only one person reads', () => {
    const html = form({ readers: readers.slice(0, 1) })
    expect(html).toContain('Só Marta Quintela lê os relatos.')
    expect(html).not.toContain('não deve ler')
  })

  it('shows the protocol and the key once, ready to be copied', () => {
    const html = draw(<KeepCodes codes={codes} onKept={nothing} />)
    expect(html).toContain(`<dd class="e-copyable">${codes.protocol}</dd>`)
    expect(html).toContain(`<dd class="e-copyable">${codes.key}</dd>`)
    expect(html).toContain('Copiar os dois')
    expect(html).toContain('Já guardei')
  })
})

describe('following a report', () => {
  const empty = { protocol: '', key: '' }

  it('fills both fields from the copied line, whichever field takes it', () => {
    const copied = `Protocolo ${codes.protocol}, chave ${codes.key}`
    expect(codesFrom(copied, 'protocol', empty)).toEqual(codes)
    expect(codesFrom(copied.toLowerCase(), 'key', empty)).toEqual(codes)
    expect(codesFrom('w3pe-8hus', 'protocol', { ...empty, key: 'AAAA' })).toEqual({
      protocol: codes.protocol,
      key: 'AAAA',
    })
  })

  it('opens only with the two codes', () => {
    const open = (given: typeof codes, error: string | null = null) =>
      draw(<CodesForm codes={given} busy={false} error={error} onCodes={nothing} onOpen={nothing} />)
    expect(open({ ...codes, key: '' })).toMatch(/<button type="submit"[^>]*disabled/)
    expect(open(codes)).not.toMatch(/<button type="submit"[^>]*disabled/)
    expect(open(codes, 'Não achei.')).toContain('role="alert">Não achei.')
  })

  it('shows the report and the answers as a conversation', () => {
    const html = draw(<Conversation report={report} />)
    expect(html).toContain('Recebido em 14 de dezembro de 2026. Situação: em análise.')
    expect(html.indexOf('interrompida')).toBeLessThan(html.indexOf('Em que dia foi?'))
    expect(html).toContain('Você, 14 de dez')
    expect(html).toContain('Quem recebe, 15 de dez')
  })
})

afterEach(() => vi.restoreAllMocks())
