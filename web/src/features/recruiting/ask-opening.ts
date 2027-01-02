import type { AskEntry } from '../../app/phone-entries.js'
import { leadsSomeone } from '../../session/session.js'
import { BriefcaseIcon } from '../../ui/icons.js'
import { messages } from './messages.js'

export const askOpening: AskEntry = {
  id: 'opening',
  order: 7,
  icon: BriefcaseIcon,
  label: messages.askOpening.label,
  visible: leadsSomeone,
  useTarget: () => ({ to: '/me/openings/new', detail: messages.askOpening.detail }),
}
