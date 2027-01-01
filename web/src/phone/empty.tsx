import type { Icon } from '@phosphor-icons/react'
import type { ReactNode } from 'react'

export function PhoneEmpty({
  icon: IconComponent,
  title,
  text,
  action,
}: {
  icon: Icon
  title: string
  text: string
  action?: ReactNode
}) {
  return (
    <section className="phn-trouble">
      <IconComponent weight="bold" aria-hidden="true" />
      <h2>{title}</h2>
      <p>{text}</p>
      {action}
    </section>
  )
}
