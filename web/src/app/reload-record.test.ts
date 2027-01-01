import { readFileSync } from 'node:fs'
import { describe, expect, it, vi } from 'vitest'
import { tellRoute } from './no-trace.js'
import {
  recordReload,
  recordThisReload,
  reloadForNewVersion,
  reloadReason,
  reloadReasonKey,
} from './reload-record.js'

const memory = () => {
  const values = new Map<string, string>()
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => void values.set(key, value),
    removeItem: (key: string) => void values.delete(key),
  }
}

describe('reload record', () => {
  it('tells a browser reload from a reload after a new version', () => {
    expect(reloadReason('reload', null)).toBe('browser_reload')
    expect(reloadReason('reload', 'chunk_recovery')).toBe('chunk_recovery')
    expect(reloadReason('navigate', null)).toBeNull()
  })

  it('sends one event with the route and the build, and nothing on a normal visit', () => {
    const storage = memory()
    const send = vi.fn()
    recordReload({ storage, navigationType: 'navigate', route: '/tracks', build: 'abc', send })
    expect(send).not.toHaveBeenCalled()
    const reload = vi.fn()
    reloadForNewVersion(storage, reload)
    expect(reload).toHaveBeenCalledOnce()
    recordReload({ storage, navigationType: 'reload', route: '/tracks', build: 'abc', send })
    expect(JSON.parse(send.mock.calls[0]?.[0])).toEqual({
      kind: 'page_reload',
      reason: 'chunk_recovery',
      route: '/tracks',
      build: 'abc',
    })
    expect(storage.getItem(reloadReasonKey)).toBeNull()
  })

  it('sends nothing from the screens that leave no trace', () => {
    const send = vi.fn<typeof fetch>(async () => new Response())
    vi.stubGlobal('fetch', send)
    vi.stubGlobal('sessionStorage', memory())
    vi.stubGlobal('performance', { getEntriesByType: () => [{ type: 'reload' }] })
    try {
      for (const pathname of ['/listening/new', '/listening/follow', '/me/tracks']) {
        vi.stubGlobal('window', { location: { pathname } })
        recordThisReload('abc')
      }
      const masked = { pathname: tellRoute }
      vi.stubGlobal('window', { location: { pathname: '/me' }, history: { state: { masked } } })
      recordThisReload('abc')
    } finally {
      vi.unstubAllGlobals()
    }
    expect(send.mock.calls.map(([, init]) => JSON.parse(String(init?.body)).route)).toEqual(['/me/tracks'])
  })

  it('no longer reloads the page by itself when an asset fails', () => {
    const html = readFileSync(new URL('../../index.html', import.meta.url), 'utf8')
    const script = html.slice(html.indexOf('<script>'), html.indexOf('</script>'))
    expect(script).not.toContain('location.reload')
  })
})
