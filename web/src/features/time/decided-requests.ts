import { useSyncExternalStore } from 'react'

let decided: ReadonlySet<string> = new Set()
const listeners = new Set<() => void>()

function change(next: Set<string>): void {
  decided = next
  for (const listener of listeners) listener()
}

export const markDecided = (id: string) => change(new Set([...decided, id]))

export const markWaiting = (id: string) => change(new Set([...decided].filter((known) => known !== id)))

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

const read = () => decided

export const useDecidedRequests = (): ReadonlySet<string> => useSyncExternalStore(subscribe, read, read)
