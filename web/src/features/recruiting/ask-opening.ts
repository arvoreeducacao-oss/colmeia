import { Briefcase } from '@phosphor-icons/react'
import type { AskEntry } from '../../app/phone-entries.js'
import { leadsSomeone } from '../../session/session.js'
import { messages } from './messages.js'

export const askOpening: AskEntry = {
  id: 'opening',
  order: 7,
  icon: Briefcase,
  label: messages.askOpening.label,
  visible: leadsSomeone,
  useTarget: () => ({ to: '/me/openings/new', detail: messages.askOpening.detail }),
}
