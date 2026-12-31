import { describe, expect, it } from 'vitest'
import { loadVault } from './use-vault.js'

const answers = (status: number) => (async () => new Response('{}', { status })) as typeof fetch
const offline = (async () => {
  throw new TypeError('fetch failed')
}) as typeof fetch

describe('loading the listening key', () => {
  it('shows the example reports without a key when no server answers in development', async () => {
    const empty = { status: null, recovery: null }
    await expect(loadVault(answers(502), true)).resolves.toEqual(empty)
    await expect(loadVault(offline, true)).resolves.toEqual(empty)
  })

  it('still tells the person when the key can not be checked', async () => {
    await expect(loadVault(answers(502), false)).rejects.toMatchObject({ status: 502 })
    await expect(loadVault(offline, false)).rejects.toThrow('fetch failed')
  })

  it('asks for no key from someone who does not receive reports', async () => {
    await expect(loadVault(answers(403), false)).resolves.toEqual({ status: null, recovery: null })
  })

  it('keeps the end of the session as an error', async () => {
    await expect(loadVault(answers(401), true)).rejects.toMatchObject({ status: 401 })
  })
})
