export type AppBarAction = { id: string; label: string; icon: string }
export type AppBarItem = AppBarAction & { iconOn?: string; badge?: number }
export type AppBarContent = { items: AppBarItem[]; active: string; action: AppBarAction }

export type AppBar = {
  version: number
  show: (bar: AppBarContent) => void
  hide: () => void
}

export type Haptic = 'tap' | 'hold' | 'pick' | 'done' | 'wrong'

type AppWindow = {
  toolsAppBar?: AppBar
  toolsAppHaptic?: (kind: Haptic) => void
}

const appWindow = (): AppWindow | undefined =>
  typeof window === 'undefined' ? undefined : (window as unknown as AppWindow)

export const oldestAppBar = 2

export function appBar(from: AppWindow | undefined = appWindow()): AppBar | null {
  const bar = from?.toolsAppBar
  return bar && bar.version >= oldestAppBar ? bar : null
}

export const inApp = (from: AppWindow | undefined = appWindow()): boolean =>
  from?.toolsAppBar !== undefined || from?.toolsAppHaptic !== undefined

export function haptic(kind: Haptic, from: AppWindow | undefined = appWindow()): void {
  try {
    from?.toolsAppHaptic?.(kind)
  } catch {
    return
  }
}

export const appBarEvent = 'toolsappbar'

export function onAppBarTap(run: (id: string) => void): () => void {
  const listen = (event: Event) => {
    const id = (event as CustomEvent<unknown>).detail
    if (typeof id === 'string') run(id)
  }
  window.addEventListener(appBarEvent, listen)
  return () => window.removeEventListener(appBarEvent, listen)
}
