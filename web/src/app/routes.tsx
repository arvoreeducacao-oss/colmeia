import type { ReactNode } from 'react'
import { type RouteObject, redirect, redirectDocument } from 'react-router'
import { AccountPage } from '../phone/account-page.js'
import { signInPageFor } from '../session/session-end.js'
import { Home } from '../shell/home.js'
import { NotFound } from '../shell/not-found.js'
import { NotOpenYet } from '../shell/not-open-yet.js'
import { PageError } from '../shell/page-error.js'
import { Shell } from '../shell/shell.js'
import { SignInPage } from '../sign-in/sign-in-page.js'
import type { Feature } from './feature.js'
import { leavesNoTrace, unmaskAddress } from './no-trace.js'

function publicRoutes(features: readonly Feature[]): RouteObject[] {
  return features.flatMap((feature) => feature.publicRoutes ?? [])
}

export function signedInRoutes(
  features: readonly Feature[],
  unknown: ReactNode = <NotFound />,
): RouteObject[] {
  return [
    { path: '/sign-in', loader: () => redirect('/') },
    ...publicRoutes(features),
    {
      element: <Shell features={features} />,
      children: [
        {
          errorElement: <PageError />,
          children: [
            { index: true, element: <Home features={features} /> },
            { path: 'me', element: <AccountPage /> },
            ...features.flatMap((feature) => feature.routes),
            { path: '*', element: unknown },
          ],
        },
      ],
    },
  ]
}

const trainingPath = 'me/tracks'

const managedTrack: Feature = {
  id: 'managed-track',
  routes: [
    {
      path: 'tracks/:trackId',
      loader: ({ params }) => redirect(`/${trainingPath}?track=${encodeURIComponent(params.trackId ?? '')}`),
    },
  ],
}

export function trainingOnlyRoutes(features: readonly Feature[]): RouteObject[] {
  const training = features.flatMap((feature) => {
    const routes = feature.routes.filter(
      ({ path }) => path === trainingPath || path?.startsWith(`${trainingPath}/`),
    )
    const nav = feature.nav?.filter(({ slot }) => slot === 'my_tracks')
    return routes.length > 0 ? [{ id: feature.id, routes, nav }] : []
  })
  const open = features.flatMap(({ id, publicRoutes }) =>
    publicRoutes ? [{ id, routes: [], publicRoutes }] : [],
  )
  return signedInRoutes([...training, managedTrack, ...open], <NotOpenYet />)
}

export function signedOutRoutes(features: readonly Feature[] = []): RouteObject[] {
  return [
    { path: '/sign-in', element: <SignInPage /> },
    ...publicRoutes(features),
    { path: '*', loader: ({ request }) => redirect(signInPageFor(new URL(request.url))) },
  ]
}

export function noTraceRoutes(features: readonly Feature[]): RouteObject[] {
  return [
    ...publicRoutes(features).filter(({ path }) => path !== undefined && leavesNoTrace(path)),
    {
      path: '*',
      loader: ({ request }) => {
        const { pathname, search } = new URL(request.url)
        unmaskAddress(globalThis.window?.history)
        return redirectDocument(`${pathname}${search}`)
      },
    },
  ]
}
