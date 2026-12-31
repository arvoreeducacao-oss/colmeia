import { describe, expect, it, vi } from 'vitest'
import { buildIn, publishedBuild } from '../app/build.js'
import { isReloadHeld } from '../app/reload-hold.js'
import { reloadForNewVersion, reloadReasonKey } from '../app/reload-record.js'
import { lessonExample } from '../features/learning/example-data.js'
import { startFlow } from '../features/learning/lesson-flow.js'
import { forgetLesson, pauseLesson } from '../features/learning/lesson-pause.js'
import {
  fieldSelector,
  freshVersion,
  hasUnsavedWork,
  lookAgainAfter,
  undoSelector,
  watchSends,
} from './fresh-version.js'

type Screen = { sheet?: boolean; undo?: boolean; fields?: string[] }

const bodyOf = ({ sheet, undo, fields = [] }: Screen) =>
  ({
    querySelector: (selector: string) => ((selector === undoSelector ? undo : sheet) ? {} : null),
    querySelectorAll: (selector: string) =>
      selector === fieldSelector ? fields.map((value) => ({ value })) : [],
  }) as unknown as HTMLElement

const page = (screen: Screen = {}, published: string | null = 'new') => {
  const state = { screen, published, now: 0 }
  const marks = new Map<string, string>()
  const storage = {
    getItem: (key: string) => marks.get(key) ?? null,
    setItem: (key: string, value: string) => void marks.set(key, value),
    removeItem: (key: string) => void marks.delete(key),
  }
  const restart = vi.fn()
  const look = vi.fn(async () => state.published)
  const onHeld = vi.fn()
  const version = freshVersion({
    own: 'old',
    published: look,
    hasWork: () => hasUnsavedWork(bodyOf(state.screen)),
    reload: () => reloadForNewVersion(storage, restart),
    onHeld,
    now: () => state.now,
  })
  const comeBack = (after = lookAgainAfter) => {
    state.now += after
    return version.seen()
  }
  return { state, storage, restart, look, onHeld, version, comeBack }
}

describe('a new version on the phone', () => {
  it('reloads when the person comes back and nothing is in progress', async () => {
    const { comeBack, restart, storage, onHeld } = page()
    await comeBack()
    expect(restart).toHaveBeenCalledOnce()
    expect(storage.getItem(reloadReasonKey)).toBe('chunk_recovery')
    expect(onHeld).not.toHaveBeenCalled()
  })

  it('never reloads over something the person wrote, and waits for the next screen', async () => {
    const { state, storage, version, comeBack, restart, onHeld } = page({ fields: ['', 'I would like to'] })
    await comeBack()
    await version.moved()
    expect(restart).not.toHaveBeenCalled()
    expect(storage.getItem(reloadReasonKey)).toBeNull()
    expect(onHeld).toHaveBeenCalled()
    state.screen = { fields: [''] }
    await version.moved()
    expect(restart).toHaveBeenCalledOnce()
  })

  it.each([
    ['a sheet is open', { sheet: true }],
    ['an undo is still counting', { undo: true }],
  ])('waits while %s', async (_, screen) => {
    const { comeBack, restart } = page(screen)
    await comeBack()
    expect(restart).not.toHaveBeenCalled()
  })

  it('stays put on the same version, without an answer and on a change of screen', async () => {
    const same = page({}, 'old')
    await same.comeBack()
    await same.version.moved()
    expect(same.restart).not.toHaveBeenCalled()
    expect(same.look).toHaveBeenCalledOnce()
    const offline = page({}, null)
    await offline.comeBack()
    expect(offline.restart).not.toHaveBeenCalled()
    const using = page()
    await using.version.moved()
    expect(using.look).not.toHaveBeenCalled()
  })

  it('looks at most once every few minutes, counting from the moment the page opened', async () => {
    const { comeBack, look } = page({}, 'old')
    await comeBack(lookAgainAfter - 1)
    expect(look).not.toHaveBeenCalled()
    await comeBack(1)
    await comeBack(60_000)
    expect(look).toHaveBeenCalledOnce()
    await comeBack()
    expect(look).toHaveBeenCalledTimes(2)
  })

  it('does not reload without the network, even when it already knew about the version', async () => {
    const { state, version, comeBack, restart } = page({ sheet: true })
    await comeBack()
    state.screen = {}
    state.published = null
    await version.moved()
    expect(restart).not.toHaveBeenCalled()
    state.published = 'new'
    await version.moved()
    expect(restart).toHaveBeenCalledOnce()
  })
})

describe('what is being sent', () => {
  it('counts a send until it is answered, not a read or a send that outlives the page', async () => {
    const answers: (() => void)[] = []
    const fetcher = vi.fn(
      () => new Promise<Response>((resolve) => answers.push(() => resolve(new Response()))),
    )
    const target = { fetch: fetcher as unknown as typeof fetch }
    const original = target.fetch
    const sends = watchSends(target)
    const read = target.fetch('/api/me')
    const visit = target.fetch('/api/visits', { method: 'POST', keepalive: true })
    expect(sends.isSending()).toBe(false)
    const send = target.fetch('/api/time-off', { method: 'POST' })
    expect(sends.isSending()).toBe(true)
    for (const answer of answers) answer()
    await Promise.all([read, visit, send])
    expect(sends.isSending()).toBe(false)
    sends.stop()
    expect(target.fetch).toBe(original)
  })

  it('stops counting a send that failed', async () => {
    const target = { fetch: (() => Promise.reject(new Error('offline'))) as typeof fetch }
    const sends = watchSends(target)
    await expect(target.fetch('/api/time-off', { method: 'POST' })).rejects.toThrow('offline')
    expect(sends.isSending()).toBe(false)
  })
})

describe('a lesson left to ask the assistant', () => {
  it('holds the reload until the person is back', () => {
    pauseLesson(lessonExample, startFlow(['q1']))
    expect(isReloadHeld()).toBe(true)
    forgetLesson(lessonExample)
    expect(isReloadHeld()).toBe(false)
  })
})

describe('the published build', () => {
  const html =
    '<link rel="modulepreload" href="/assets/index-CHUNK000.js"><script type="module" crossorigin src="/assets/index-NEW00000.js"></script>'

  it('reads the main file of the page, past the cache', async () => {
    const fetcher = vi.fn(async () => new Response(html))
    expect(await publishedBuild(fetcher)).toBe('NEW00000')
    expect(fetcher).toHaveBeenCalledWith('/', { cache: 'no-store', credentials: 'same-origin' })
    expect(buildIn('<html></html>')).toBeNull()
  })

  it('has no answer when the network or the server fails', async () => {
    expect(await publishedBuild(async () => Promise.reject(new Error('offline')))).toBeNull()
    expect(await publishedBuild(async () => new Response(html, { status: 502 }))).toBeNull()
  })
})
