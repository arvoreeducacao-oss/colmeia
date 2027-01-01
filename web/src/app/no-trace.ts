export const tellRoute = '/view/1'
export const followRoute = '/view/2'
export const shownAddress = '/me'

export const publicPages = {
  '/listening/new': '/public/listening',
  '/listening/follow': '/public/listening/follow',
} as const

const routes: readonly string[] = [tellRoute, followRoute, ...Object.keys(publicPages)]

export const leavesNoTrace = (pathname: string): boolean => routes.includes(pathname.replace(/\/+$/, ''))

type Masked = { masked?: { pathname?: unknown } } | null | undefined
type Opened = { location: { pathname: string }; history?: { state: unknown } }

export function openedPath({ location, history }: Opened = window): string {
  const pathname = (history?.state as Masked)?.masked?.pathname
  return typeof pathname === 'string' ? pathname : location.pathname
}

export function unmaskAddress(history: Pick<History, 'state' | 'replaceState'> | undefined): void {
  if (!(history?.state as Masked)?.masked) return
  history?.replaceState({ ...history.state, masked: undefined }, '')
}
