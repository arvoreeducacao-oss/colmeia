import { type ReactNode, useState } from 'react'
import { Button } from '../ui/button.js'
import { Dialog } from '../ui/dialog.js'
import { HoldNote } from '../ui/hold.js'
import { haptic } from './app-bridge.js'
import { phoneMessages } from './messages.js'

export function ConfirmSheet({
  open,
  title,
  text,
  action,
  working,
  back,
  blocked = false,
  describe,
  children,
  onClose,
  onConfirm,
}: {
  open: boolean
  title: string
  text?: string
  action: string
  working: string
  back: string
  blocked?: boolean
  describe: (error: unknown) => string
  children?: ReactNode
  onClose: () => void
  onConfirm: () => Promise<void>
}) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const confirm = async () => {
    if (busy || blocked) return
    setBusy(true)
    setError(null)
    try {
      await onConfirm()
    } catch (caught) {
      haptic('wrong')
      setError(describe(caught))
      setBusy(false)
    }
  }
  const close = () => {
    if (busy) return
    setError(null)
    onClose()
  }
  return (
    <Dialog open={open} onClose={close} title={title} description={text}>
      {children}
      <div className="phn-sheet-actions">
        <HoldNote />
        {error ? (
          <p className="e-field-error" role="alert">
            {error}
          </p>
        ) : null}
        <Button variant="primary" sends disabled={blocked} aria-busy={busy} onClick={() => void confirm()}>
          {busy ? working : error ? phoneMessages.retry : action}
        </Button>
        <Button disabled={busy} onClick={close}>
          {back}
        </Button>
      </div>
    </Dialog>
  )
}
