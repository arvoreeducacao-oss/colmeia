import { useEffect, useRef } from 'react'
import { useLocation } from 'react-router'
import { loadedBuild, markStale, publishedBuild } from '../app/build.js'
import { isReloadHeld } from '../app/reload-hold.js'
import { reloadForNewVersion } from '../app/reload-record.js'
import { isCovered } from './use-app-bar.js'

export const lookAgainAfter = 5 * 60_000

export const undoSelector = '.phn-notice-action'
const choiceSelector = '[role="radio"], [role="checkbox"]'
export const fieldSelector = 'input, textarea, [contenteditable="true"]'

export function hasUnsavedWork(body: Pick<ParentNode, 'querySelector' | 'querySelectorAll'>): boolean {
  if (isCovered(body) || body.querySelector(undoSelector)) return true
  return [...body.querySelectorAll<HTMLElement & { value?: string }>(fieldSelector)].some(
    (field) => (field.value ?? field.textContent ?? '').trim() !== '',
  )
}

export function watchSends(target: Pick<Window, 'fetch'>) {
  const original = target.fetch
  let open = 0
  const counted: typeof fetch = async (input, init) => {
    const method = init?.method ?? (input instanceof Request ? input.method : 'GET')
    if (init?.keepalive || /^(get|head)$/i.test(method)) return original(input, init)
    open += 1
    try {
      return await original(input, init)
    } finally {
      open -= 1
    }
  }
  target.fetch = counted
  return {
    isSending: () => open > 0,
    stop: () => {
      if (target.fetch === counted) target.fetch = original
    },
  }
}

export function freshVersion({
  own,
  published = publishedBuild,
  hasWork,
  reload = reloadForNewVersion,
  onHeld = markStale,
  now = Date.now,
}: {
  own: string | null
  published?: () => Promise<string | null>
  hasWork: () => boolean
  reload?: () => void
  onHeld?: () => void
  now?: () => number
}) {
  let looked = now()
  let waiting = false

  const look = async () => {
    const build = await published()
    if (!build || !own) return
    waiting = build !== own
    if (!waiting) return
    if (hasWork()) onHeld()
    else reload()
  }

  return {
    seen: async () => {
      if (now() - looked < lookAgainAfter) return
      looked = now()
      await look()
    },
    moved: async () => {
      if (waiting) await look()
    },
  }
}

export function useFreshVersion(onTask: boolean): void {
  const { key } = useLocation()
  const task = useRef(onTask)
  task.current = onTask
  const picked = useRef(false)
  const version = useRef<ReturnType<typeof freshVersion> | null>(null)

  useEffect(() => {
    const sends = watchSends(window)
    const isGuarded = () => !window.dispatchEvent(new Event('beforeunload', { cancelable: true }))
    const current = freshVersion({
      own: loadedBuild(),
      hasWork: () =>
        task.current ||
        picked.current ||
        isReloadHeld() ||
        sends.isSending() ||
        hasUnsavedWork(document.body) ||
        isGuarded(),
    })
    const onClick = ({ target }: MouseEvent) => {
      if (target instanceof Element && target.closest(choiceSelector)) picked.current = true
    }
    const onVisibility = () => {
      if (document.visibilityState === 'visible') void current.seen()
    }
    version.current = current
    document.addEventListener('visibilitychange', onVisibility)
    document.addEventListener('click', onClick, true)
    return () => {
      document.removeEventListener('visibilitychange', onVisibility)
      document.removeEventListener('click', onClick, true)
      sends.stop()
    }
  }, [])

  useEffect(() => {
    if (!key) return
    picked.current = false
    void version.current?.moved()
  }, [key])
}
