import { describe, expect, it } from 'vitest'
import { z } from 'zod'
import { fetchJson } from './fetch-json.js'
import { isOffline, lastLoadedAt, noteLoaded } from './network.js'

const answer = (status: number) => (async () => Response.json({}, { status })) as typeof fetch

describe('the connection', () => {
  it('is down only when the browser says so', () => {
    expect(isOffline({ onLine: false })).toBe(true)
    expect(isOffline({ onLine: true })).toBe(false)
    expect(isOffline(undefined)).toBe(false)
  })

  it('remembers when the server last answered and not when it refused', async () => {
    noteLoaded(1)
    await expect(fetchJson('/api/x', z.object({}), {}, answer(500))).rejects.toThrow()
    expect(lastLoadedAt()).toBe(1)
    await fetchJson('/api/x', z.object({}), {}, answer(200))
    expect(lastLoadedAt()).toBeGreaterThan(1)
  })
})
