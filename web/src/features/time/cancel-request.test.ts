import { describe, expect, it } from 'vitest'
import type { PhoneNotice } from '../../phone/frame.js'
import { cancelRequest } from './cancel-request.js'

function answering(status: number, body: unknown) {
  const notices: PhoneNotice[] = []
  const fetcher = (async () => Response.json(body, { status })) as typeof fetch
  return { notices, deps: { fetcher, notify: (notice: PhoneNotice) => notices.push(notice) } }
}

describe('withdrawing a request on the phone', () => {
  it('confirms once the server took it', async () => {
    const { notices, deps } = answering(200, {})
    expect(await cancelRequest('request-1', deps)).toBe(true)
    expect(notices).toEqual([{ tone: 'ok', text: 'Pedido cancelado.' }])
  })

  it('closes and says so when the answer came first', async () => {
    const { notices, deps } = answering(409, { error: 'not_pending' })
    expect(await cancelRequest('request-1', deps)).toBe(true)
    expect(notices).toEqual([{ tone: 'idle', text: 'Este pedido já foi respondido.' }])
  })

  it('stays open to try again when the server fails', async () => {
    const { notices, deps } = answering(500, {})
    expect(await cancelRequest('request-1', deps)).toBe(false)
    expect(notices).toEqual([])
  })
})
