import { WarningCircle } from '@phosphor-icons/react'
import { Button } from '../ui/button.js'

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
  return (
    <section className="phn-trouble" role="alert">
      <WarningCircle weight="bold" aria-hidden="true" />
      <h2>{title}</h2>
      <p>{text}</p>
      <Button onClick={onRetry}>{retry}</Button>
    </section>
  )
}
