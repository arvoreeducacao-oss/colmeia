import { useSyncExternalStore } from 'react'

let loadedAt: number | null = null

export const noteLoaded = (now: number = Date.now()): void => {
  loadedAt = now
}

export const lastLoadedAt = (): number | null => loadedAt

type Connection = Pick<Navigator, 'onLine'>

export const isOffline = (connection: Connection | undefined = globalThis.navigator): boolean =>
  connection?.onLine === false

export function watchConnection(onChange: () => void): () => void {
  window.addEventListener('online', onChange)
  window.addEventListener('offline', onChange)
  return () => {
    window.removeEventListener('online', onChange)
    window.removeEventListener('offline', onChange)
  }
}

export const useOffline = (): boolean =>
  useSyncExternalStore(
    watchConnection,
    () => isOffline(),
    () => false,
  )
