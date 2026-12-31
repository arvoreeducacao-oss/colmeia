import { Handshake } from '@phosphor-icons/react'
import { useResource } from '../../api/use-resource.js'
import type { AskEntry } from '../../app/phone-entries.js'
import { plural } from '../../i18n/format.js'
import { loadMyReferrals } from './api.js'
import { referralMessages } from './messages.js'

const t = referralMessages.ask
const to = '/me/referrals/new'

export const askReferral: AskEntry = {
  id: 'referral',
  order: 5,
  icon: Handshake,
  label: t.label,
  useTarget: () => {
    const resource = useResource(loadMyReferrals)
    if (resource.status === 'loading') return 'loading'
    if (resource.status === 'error') return { to }
    return { to, detail: plural(resource.data.openings.length, t.openings) }
  },
}
