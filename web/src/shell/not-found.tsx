import { Compass } from '@phosphor-icons/react'
import { PhoneEmpty } from '../phone/empty.js'
import { useInPhoneFrame } from '../phone/frame.js'
import { ButtonLink } from '../ui/button.js'
import { EmptyState } from '../ui/empty-state.js'
import { messages } from './messages.js'
import { PageHeader } from './page-header.js'

function PhoneNotFound() {
  return (
    <>
      <PageHeader title={messages.brand} />
      <PhoneEmpty
        icon={Compass}
        title={messages.notFound.title}
        text={messages.notFound.text}
        action={<ButtonLink to="/">{messages.notFound.today}</ButtonLink>}
      />
    </>
  )
}

export function NotFound() {
  const phone = useInPhoneFrame()
  if (phone) return <PhoneNotFound />
  return (
    <>
      <PageHeader title={messages.notFound.title} />
      <div className="e-body">
        <EmptyState
          icon={Compass}
          title={messages.notFound.text}
          action={<ButtonLink to="/">{messages.notFound.back}</ButtonLink>}
        />
      </div>
    </>
  )
}
