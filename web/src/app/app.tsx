import { useMemo, useState } from 'react'
import { createBrowserRouter, RouterProvider } from 'react-router'
import { useResource } from '../api/use-resource.js'
import { opensInFrame, PhoneNotOpened, PhoneOpening } from '../phone/opening.js'
import { usePhone } from '../phone/use-phone.js'
import type { Session, SessionLoader } from '../session/session.js'
import { SessionProvider } from '../session/session-context.js'
import { BrandMark } from '../shell/brand-mark.js'
import { messages } from '../shell/messages.js'
import { Button } from '../ui/button.js'
import { EmptyState } from '../ui/empty-state.js'
import { WarningCircleIcon } from '../ui/icons.js'
import { Skeleton } from '../ui/skeleton.js'
import type { Feature } from './feature.js'
import { leavesNoTrace, openedPath } from './no-trace.js'
import { noTraceRoutes, signedInRoutes, signedOutRoutes, trainingOnlyRoutes } from './routes.js'

function SignedIn({ session, features }: { session: Session; features: readonly Feature[] }) {
  const router = useMemo(
    () => createBrowserRouter(session.trainingOnly ? trainingOnlyRoutes(features) : signedInRoutes(features)),
    [features, session.trainingOnly],
  )
  return (
    <SessionProvider session={session}>
      <RouterProvider router={router} />
    </SessionProvider>
  )
}

function SignedOut({ features }: { features: readonly Feature[] }) {
  const router = useMemo(() => createBrowserRouter(signedOutRoutes(features)), [features])
  return <RouterProvider router={router} />
}

function NoTrace({ features }: { features: readonly Feature[] }) {
  const router = useMemo(() => createBrowserRouter(noTraceRoutes(features)), [features])
  return <RouterProvider router={router} />
}

type AppProps = { features: readonly Feature[]; loadSession: SessionLoader }

export function App(props: AppProps) {
  const [noTrace] = useState(() => leavesNoTrace(openedPath()))
  return noTrace ? <NoTrace features={props.features} /> : <WithSession {...props} />
}

function WithSession({ features, loadSession }: AppProps) {
  const session = useResource(loadSession)
  const phone = usePhone()
  if (session.status === 'loading') {
    const { pathname } = window.location
    if (isPublicPath(pathname)) return null
    if (phone && opensInFrame(pathname)) return <PhoneOpening pathname={pathname} />
    return (
      <>
        <Skeleton shape="shell" label={messages.loading} />
        <span className="app-opening">
          <BrandMark drawing />
        </span>
      </>
    )
  }
  if (session.status === 'error') {
    const { pathname } = window.location
    if (phone && opensInFrame(pathname)) {
      return <PhoneNotOpened pathname={pathname} {...messages.loadError} onRetry={() => session.retry?.()} />
    }
    return (
      <main className="app-error">
        <EmptyState
          icon={WarningCircleIcon}
          title={messages.loadError.title}
          text={messages.loadError.text}
          action={<Button onClick={() => window.location.reload()}>{messages.loadError.retry}</Button>}
        />
      </main>
    )
  }
  if (!session.data) return <SignedOut features={features} />
  return <SignedIn session={session.data} features={features} />
}

export function isPublicPath(path: string): boolean {
  return path === '/careers' || path.startsWith('/careers/')
}
