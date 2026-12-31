import { useEffect, useRef, useState } from 'react'
import { type AppBar, type AppBarContent, appBar, onAppBarTap } from './app-bridge.js'

const coverSelector =
  ':scope > :is([role="dialog"], [role="alertdialog"], [data-radix-popper-content-wrapper])'

export function isCovered(body: Pick<ParentNode, 'querySelector'>): boolean {
  return body.querySelector(coverSelector) !== null
}

export function useCovered(): boolean {
  const [covered, setCovered] = useState(false)
  useEffect(() => {
    const look = () => setCovered(isCovered(document.body))
    const observer = new MutationObserver(look)
    observer.observe(document.body, { childList: true })
    look()
    return () => observer.disconnect()
  }, [])
  return covered
}

export function useAppBar(content: AppBarContent | null, onTap: (id: string) => void): AppBar | null {
  const [bar] = useState(() => appBar())
  const covered = useCovered()
  const latest = useRef(onTap)
  latest.current = onTap
  const shown = useRef(false)
  const wanted = content && !covered ? JSON.stringify(content) : null

  useEffect(() => {
    if (!bar) return
    if (wanted) {
      bar.show(JSON.parse(wanted) as AppBarContent)
      shown.current = true
    } else if (shown.current) {
      bar.hide()
    }
  }, [bar, wanted])

  useEffect(() => {
    if (!bar) return
    const stop = onAppBarTap((id) => latest.current(id))
    return () => {
      stop()
      if (shown.current) bar.hide()
      shown.current = false
    }
  }, [bar])

  return bar
}
