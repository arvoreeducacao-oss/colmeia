import { useEffect, useRef } from 'react'
import { useBlocker } from 'react-router'
import { AlertDialog } from '../../ui/alert-dialog.js'

export function useLeaveGuard(holds: boolean) {
  const allowed = useRef(false)
  const blocker = useBlocker(() => holds && !allowed.current)
  useEffect(() => {
    if (!holds) return
    const onLeave = (event: BeforeUnloadEvent) => event.preventDefault()
    window.addEventListener('beforeunload', onLeave)
    return () => window.removeEventListener('beforeunload', onLeave)
  }, [holds])
  return {
    blocker,
    allow: () => {
      allowed.current = true
    },
  }
}

export function LeaveGuard({
  blocker,
  title,
  text,
  confirm,
  stay,
}: {
  blocker: ReturnType<typeof useBlocker>
  title: string
  text: string
  confirm: string
  stay: string
}) {
  return (
    <AlertDialog
      open={blocker.state === 'blocked'}
      onOpenChange={(open) => {
        if (!open) blocker.reset?.()
      }}
      title={title}
      text={text}
      confirmLabel={confirm}
      cancelLabel={stay}
      sends={false}
      onConfirm={() => blocker.proceed?.()}
    />
  )
}
