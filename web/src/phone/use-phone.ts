import { useSyncExternalStore } from 'react'

export const phoneQuery =
  '(max-width: 640px), (max-width: 960px) and (max-height: 500px) and (pointer: coarse)'

const query = () => (typeof window === 'undefined' ? undefined : window.matchMedia?.(phoneQuery))

function subscribe(onChange: () => void): () => void {
  const list = query()
  list?.addEventListener('change', onChange)
  return () => list?.removeEventListener('change', onChange)
}

export function usePhone(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => query()?.matches === true,
    () => false,
  )
}
