import { Question } from '@phosphor-icons/react'
import { type ReactNode, useState } from 'react'
import { Dialog } from '../ui/dialog.js'
import { haptic } from './app-bridge.js'

export function HelpSheet({
  label,
  text = '',
  children,
}: {
  label: string
  text?: string
  children?: ReactNode
}) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button
        type="button"
        className="phn-help"
        aria-label={label}
        onClick={() => {
          haptic('tap')
          setOpen(true)
        }}
      >
        <Question weight="bold" aria-hidden="true" />
      </button>
      <Dialog open={open} onClose={() => setOpen(false)} title={label}>
        {children ?? (
          <div className="phn-sheet-lines">
            {text.split(/(?<=\.)\s+/).map((sentence) => (
              <p key={sentence} className="phn-sheet-text">
                {sentence}
              </p>
            ))}
          </div>
        )}
      </Dialog>
    </>
  )
}
