import { useInPhoneFrame } from '../phone/frame.js'
import { PhoneTrouble } from '../phone/trouble.js'
import { Button } from '../ui/button.js'
import { EmptyState } from '../ui/empty-state.js'
import { WarningCircleIcon } from '../ui/icons.js'
import { messages } from './messages.js'

const reload = () => window.location.reload()

export function PageError() {
  const phone = useInPhoneFrame()
  if (phone) return <PhoneTrouble {...messages.pageError} onRetry={reload} />
  return (
    <div className="e-body" role="alert">
      <EmptyState
        icon={WarningCircleIcon}
        title={messages.pageError.title}
        text={messages.pageError.text}
        action={<Button onClick={reload}>{messages.pageError.retry}</Button>}
      />
    </div>
  )
}
