import { haptic } from '../../phone/app-bridge.js'
import type { PhoneNotice } from '../../phone/frame.js'
import { cancelTimeOff, notPending } from './api.js'
import { phoneTimeOffMessages } from './phone-messages.js'

const t = phoneTimeOffMessages.requests

export type CancelDeps = {
  notify: (notice: PhoneNotice) => void
  fetcher?: typeof fetch
}

export async function cancelRequest(id: string, { notify, fetcher }: CancelDeps): Promise<boolean> {
  try {
    await cancelTimeOff(id, fetcher)
  } catch (error) {
    haptic('wrong')
    if (!notPending(error)) return false
    notify({ tone: 'idle', text: t.answered })
    return true
  }
  haptic('done')
  notify({ tone: 'ok', text: t.cancelled })
  return true
}
