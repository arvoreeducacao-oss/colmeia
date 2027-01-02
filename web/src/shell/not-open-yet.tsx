import { ButtonLink } from '../ui/button.js'
import { EmptyState } from '../ui/empty-state.js'
import { HourglassMediumIcon } from '../ui/icons.js'
import { messages } from './messages.js'
import { PageHeader } from './page-header.js'

export function NotOpenYet() {
  return (
    <>
      <PageHeader title={messages.brand} />
      <div className="e-body">
        <EmptyState
          icon={HourglassMediumIcon}
          title={messages.notOpenYet.title}
          text={messages.notOpenYet.text}
          action={<ButtonLink to="/">{messages.notOpenYet.action}</ButtonLink>}
        />
      </div>
    </>
  )
}
