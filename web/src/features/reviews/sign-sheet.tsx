import type { ComponentProps } from 'react'
import { ConfirmSheet } from '../../phone/confirm-sheet.js'
import { performanceMessages } from './performance-messages.js'

export function SignSheet({
  onSign,
  ...sheet
}: Omit<ComponentProps<typeof ConfirmSheet>, 'working' | 'back' | 'onConfirm'> & {
  onSign: () => Promise<void>
}) {
  return (
    <ConfirmSheet
      {...sheet}
      working={performanceMessages.phone.signing}
      back={performanceMessages.review.keepEditing}
      onConfirm={onSign}
    />
  )
}
