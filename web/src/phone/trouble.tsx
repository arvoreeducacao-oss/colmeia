import { Button } from '../ui/button.js'
import { WarningCircleIcon, WifiSlashIcon } from '../ui/icons.js'
import { phoneMessages } from './messages.js'
import { useBackOnline } from './offline.js'

export function PhoneTrouble({
  title,
  text,
  retry,
  onRetry,
}: {
  title: string
  text: string
  retry: string
  onRetry: () => void
}) {
  const offline = useBackOnline(onRetry)
  const Icon = offline ? WifiSlashIcon : WarningCircleIcon
  return (
    <section className="phn-trouble" role="alert">
      <Icon weight="bold" aria-hidden="true" />
      <h2>{offline ? phoneMessages.offline.title : title}</h2>
      <p>{offline ? phoneMessages.offline.text : text}</p>
      <Button onClick={onRetry}>{retry}</Button>
    </section>
  )
}
