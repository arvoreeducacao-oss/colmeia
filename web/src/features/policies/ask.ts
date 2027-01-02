import { useResource } from '../../api/use-resource.js'
import type { AskEntry } from '../../app/phone-entries.js'
import { ScrollIcon } from '../../ui/icons.js'
import { loadReadable } from './api.js'
import { policiesMessages } from './messages.js'

const t = policiesMessages.askAnything

export const askPolicy: AskEntry = {
  id: 'policy',
  order: 6,
  icon: ScrollIcon,
  label: t.label,
  useTarget: () => {
    const resource = useResource(loadReadable)
    if (resource.status !== 'ready' || resource.data.length === 0) return null
    return { to: '/me/policies', detail: t.detail }
  },
}
