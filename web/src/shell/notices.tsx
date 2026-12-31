import { useLocation } from 'react-router'
import { useStaleBuild } from '../app/build.js'
import type { Feature } from '../app/feature.js'
import { reloadForNewVersion } from '../app/reload-record.js'
import { signInHref, useSessionEnded } from '../session/session-end.js'
import { Button } from '../ui/button.js'
import { messages } from './messages.js'

export function NewVersionBar() {
  return (
    <div className="app-new-version" role="status">
      <span>{messages.newVersion.text}</span>
      <Button variant="primary" size="sm" onClick={() => reloadForNewVersion()}>
        {messages.newVersion.reload}
      </Button>
    </div>
  )
}

export function SessionEndedBar({ href }: { href: string }) {
  return (
    <div className="app-new-version" role="alert">
      <span>{messages.sessionEnded.text}</span>
      <a className="e-btn e-btn-primary e-btn-sm" href={href}>
        {messages.sessionEnded.signIn}
      </a>
    </div>
  )
}

export function SessionEndedNotice() {
  const location = useLocation()
  return useSessionEnded() ? <SessionEndedBar href={signInHref(location)} /> : null
}

export function NewVersionNotice() {
  return useStaleBuild() ? <NewVersionBar /> : null
}

export function HomeNotices({ features }: { features: readonly Feature[] }) {
  return features.map(({ id, homeNotice: Notice }) => (Notice ? <Notice key={id} /> : null))
}
