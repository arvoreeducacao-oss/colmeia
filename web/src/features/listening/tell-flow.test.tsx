// @vitest-environment happy-dom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { pageText } from '../../../../src/listening/public.js'
import { App } from '../../app/app.js'
import { recordThisReload } from '../../app/reload-record.js'
import { phoneMessages } from '../../phone/messages.js'
import { fixtureSession } from '../../session/fixture-session.js'
import type { SessionLoader } from '../../session/session.js'
import { messages } from '../../shell/messages.js'
import { feature } from './feature.js'
import { tellMessages } from './tell-messages.js'

vi.mock('../../phone/use-phone.js', () => ({ usePhone: () => true }))

const told = 'Uma pessoa foi interrompida na reunião.'
const added = 'Foi na terça.'
const answer = 'Em que dia foi?'
const codes = { protocol: 'W3PE-8HUS', key: 'AAAA-BBBB-CCCC-DDDD' }
const report = {
  protocol: codes.protocol,
  status: 'in_review',
  receivedOn: '2026-12-14',
  content: told,
  messages: [{ author: 'recipient', text: answer, at: '2026-12-15T13:00:00Z' }],
}
const answers: Record<string, unknown> = {
  'GET /public/listening': { recipients: [{ id: 'r1', name: 'Marta Quintela' }] },
  'POST /public/listening': codes,
  'POST /public/listening/follow': report,
  'POST /public/listening/follow/messages': {
    ...report,
    messages: [...report.messages, { author: 'reporter', text: added, at: '2026-12-16T13:00:00Z' }],
  },
}

type Sent = { way: string; init: RequestInit }

const sent: Sent[] = []
const loadSession = vi.fn<SessionLoader>(async () => ({ ...fixtureSession, roles: ['employee'] }))
const levels = ['debug', 'error', 'info', 'log', 'warn'] as const
let root: Root
let box: HTMLElement

class AnotherWayOut {
  constructor() {
    sent.push({ way: 'another way out', init: {} })
  }
}

const settle = () =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(400)
  })

async function openApp() {
  box = document.createElement('div')
  document.body.append(box)
  root = createRoot(box)
  act(() => root.render(<App features={[feature]} loadSession={loadSession} />))
  await settle()
}

function closeApp() {
  act(() => root.unmount())
  box.remove()
}

async function tap(name: string) {
  const found = [...document.querySelectorAll<HTMLElement>('a, button')].find(
    (node) => node.textContent?.trim() === name || node.getAttribute('aria-label') === name,
  )
  if (!found) throw new Error(`nothing to tap with the name ${name}`)
  act(() => found.click())
  await settle()
}

function field(label: string): HTMLInputElement | HTMLTextAreaElement {
  const found = [...document.querySelectorAll('label')].find((node) => node.textContent?.trim() === label)
  const control = found && document.getElementById(found.htmlFor)
  if (!control) throw new Error(`no field with the label ${label}`)
  return control as HTMLInputElement | HTMLTextAreaElement
}

function type(label: string, text: string) {
  const control = field(label)
  const setter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(control), 'value')?.set
  act(() => {
    setter?.call(control, text)
    control.dispatchEvent(new Event('input', { bubbles: true }))
  })
}

async function openTell() {
  sent.length = 0
  await tap(phoneMessages.accountPage.tell)
}

async function openReport() {
  type(pageText.protocol, codes.protocol)
  type(pageText.key, codes.key)
  await tap(pageText.open)
}

const stored = (store: Storage) =>
  Array.from({ length: store.length }, (_, index) => {
    const name = store.key(index) ?? ''
    return [name, store.getItem(name)]
  })

function expectNoTrace() {
  for (const { way, init } of sent) {
    expect(way).toMatch(/^(GET|POST) \/public\/listening(\/follow(\/messages)?)?$/)
    expect(init).toMatchObject({ credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store' })
    expect(Object.keys(init.headers ?? {})).toEqual(['accept'])
  }
  expect(box.querySelector('img, iframe')).toBeNull()
  expect(document.title).toBe(messages.brand)
  expect(document.querySelector('h1')).toBeNull()
  expect(`${window.location.pathname}${window.location.search}${window.location.hash}`).toBe('/me')
  const spoken = levels.flatMap((level) => vi.mocked(console[level]).mock.calls.flat().map(String))
  const kept = JSON.stringify([stored(localStorage), stored(sessionStorage), window.history.state, spoken])
  for (const secret of [told, added, codes.protocol, codes.key]) expect(kept).not.toContain(secret)
}

beforeEach(() => {
  vi.useFakeTimers({
    now: new Date('2026-12-16T15:00:00Z'),
    toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'],
  })
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL, init: RequestInit = {}) => {
      const way = `${init.method ?? 'GET'} ${String(input)}`
      sent.push({ way, init })
      const body = answers[way]
      return new Response(JSON.stringify(body ?? {}), { status: body ? 200 : 404 })
    }),
  )
  for (const name of ['XMLHttpRequest', 'WebSocket', 'EventSource']) vi.stubGlobal(name, AnotherWayOut)
  Object.defineProperty(navigator, 'sendBeacon', { configurable: true, value: () => new AnotherWayOut() })
  for (const level of levels) vi.spyOn(console, level)
  window.history.replaceState(null, '', '/me')
  sent.length = 0
  loadSession.mockClear()
})

afterEach(() => {
  closeApp()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  vi.useRealTimers()
})

describe('from the account to the listening channel and back', () => {
  it('sends nothing with the session while the screens are open, whatever wakes the page', async () => {
    await openApp()
    expect(loadSession).toHaveBeenCalledOnce()
    await openTell()
    expect(field(pageText.textLabel).value).toBe('')
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'))
      for (const name of ['focus', 'online', 'pageshow']) window.dispatchEvent(new Event(name))
    })
    await act(async () => {
      await vi.advanceTimersByTimeAsync(15 * 60_000)
    })
    expect(sent.map(({ way }) => way)).toEqual(['GET /public/listening'])
    expect(loadSession).toHaveBeenCalledOnce()
    expectNoTrace()
  })

  it('tells, follows and loads again without the session, and forgets everything on the way out', async () => {
    await openApp()
    await openTell()
    type(pageText.textLabel, told)
    await tap(pageText.send)
    expect(box.textContent).toContain(codes.key)
    expectNoTrace()

    await tap(tellMessages.kept)
    expect(box.textContent).toContain(phoneMessages.accountPage.tell)
    expect(box.textContent).not.toContain(codes.key)
    await openTell()
    expect(field(pageText.textLabel).value).toBe('')
    await tap(pageText.follow)
    expect([field(pageText.protocol).value, field(pageText.key).value]).toEqual(['', ''])

    await openReport()
    expect(box.textContent).toContain(answer)
    type(pageText.addLabel, added)
    await tap(pageText.add)
    expect(box.textContent).toContain(added)
    expectNoTrace()

    await tap(phoneMessages.back)
    expect([field(pageText.protocol).value, field(pageText.key).value]).toEqual(['', ''])
    await openReport()
    expect(box.textContent).toContain(told)

    closeApp()
    loadSession.mockClear()
    vi.spyOn(performance, 'getEntriesByType').mockReturnValue([{ type: 'reload' }] as never)
    recordThisReload('abc')
    await openApp()
    expect(loadSession).not.toHaveBeenCalled()
    expect(box.textContent).not.toContain(told)
    expect([field(pageText.protocol).value, field(pageText.key).value]).toEqual(['', ''])
    expectNoTrace()
  })

  it('opens by the address without the session, and hides the address', async () => {
    window.history.replaceState(null, '', '/listening/follow?open')
    await openApp()
    expect(loadSession).not.toHaveBeenCalled()
    expect([field(pageText.protocol).value, field(pageText.key).value]).toEqual(['', ''])
    expect(sent).toEqual([])
    expectNoTrace()
  })

  it('forgets what was written when the browser keeps the page to go back to it', async () => {
    await openApp()
    await openTell()
    type(pageText.textLabel, told)
    expect(field(pageText.textLabel).value).toBe(told)
    act(() => {
      window.dispatchEvent(new Event('pagehide'))
    })
    await settle()
    expect(field(pageText.textLabel).value).toBe('')
    expectNoTrace()
  })
})
