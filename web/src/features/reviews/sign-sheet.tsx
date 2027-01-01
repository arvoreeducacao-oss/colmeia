import { useState } from 'react'
import { haptic } from '../../phone/app-bridge.js'
import { Button } from '../../ui/button.js'
import { Dialog } from '../../ui/dialog.js'
import { HoldNote } from '../../ui/hold.js'
import { performanceMessages } from './performance-messages.js'

const own = performanceMessages.phone

export function SignSheet({
  open,
  title,
  text,
  action,
  describe,
  onClose,
  onSign,
}: {
  open: boolean
  title: string
  text: string
  action: string
  describe: (error: unknown) => string
  onClose: () => void
  onSign: () => Promise<void>
}) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const sign = async () => {
    if (busy) return
    setBusy(true)
    setError(null)
    try {
      await onSign()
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
      <div className="phn-sheet-actions">
        <HoldNote />
        {error ? (
          <p className="e-field-error" role="alert">
            {error}
          </p>
        ) : null}
        <Button variant="primary" sends aria-busy={busy} onClick={() => void sign()}>
          {busy ? own.signing : error ? performanceMessages.failure.retry : action}
        </Button>
        <Button disabled={busy} onClick={close}>
          {performanceMessages.review.keepEditing}
        </Button>
      </div>
    </Dialog>
  )
}
