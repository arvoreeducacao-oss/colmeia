import { describe, expect, it, vi } from 'vitest'
import { ADMINS_READ_TIMEOUT_MS, createAdminsReader } from './admins-reader.js'
import { fakeFetch, headerOf } from './fake-fetch.js'
import { READ_TIMEOUT_MS } from './http.js'

const config = { baseUrl: 'https://platform.example.com/api', apiKey: 'key-1' }

describe('admins reader', () => {
  it('reads the admins with the service key, read only', async () => {
    const { fetcher, calls } = fakeFetch({
      'https://platform.example.com/api/internal/colmeia/admins': [
        {
          admins: [
            { userId: 12, email: 'ana@example.com', name: 'Ana Prado' },
            { userId: 34, email: 'bt@example.com', name: null },
          ],
        },
      ],
    })
    expect(await createAdminsReader('school-app', config, fetcher).read()).toEqual([
      { id: '12', emails: ['ana@example.com'], name: 'Ana Prado', login: null, active: true },
      { id: '34', emails: ['bt@example.com'], name: null, login: null, active: true },
    ])
    expect(calls).toHaveLength(1)
    expect(calls[0]?.init?.method).toBe('GET')
    expect(calls[0]?.init?.redirect).toBe('manual')
    expect(headerOf(calls[0], 'x-api-key')).toBe('key-1')
  })

  it('waits longer than the other readers, since the platform scans every user', async () => {
    const timeout = vi.spyOn(AbortSignal, 'timeout')
    const { fetcher } = fakeFetch({
      'https://platform.example.com/api/internal/colmeia/admins': [{ admins: [] }],
    })
    await createAdminsReader('school-app', config, fetcher).read()
    expect(timeout).toHaveBeenCalledWith(ADMINS_READ_TIMEOUT_MS)
    expect(ADMINS_READ_TIMEOUT_MS).toBeGreaterThan(READ_TIMEOUT_MS)
    timeout.mockRestore()
  })

  it('fails with the system and the status only', async () => {
    const { fetcher } = fakeFetch({
      'https://platform.example.com': [{ status: 403, body: { secret: 'key-1' } }],
    })
    const failure = await createAdminsReader('school-app', config, fetcher)
      .read()
      .catch((error: Error) => error)
    expect((failure as Error).message).toBe('school-app admins failed with status 403')
  })

  it('treats a redirect as a failure', async () => {
    const { fetcher } = fakeFetch({
      'https://platform.example.com': [
        { status: 302, headers: { location: 'https://elsewhere.example.com' } },
      ],
    })
    await expect(createAdminsReader('school-app', config, fetcher).read()).rejects.toThrow(
      'school-app admins failed with status 302',
    )
  })
})
