import { useEffect, useLayoutEffect, useState, useSyncExternalStore } from 'react'
import { messages } from '../shell/messages.js'
import { pageTitle } from '../shell/page-header.js'
import { watchSheetDrag } from './sheet-drag.js'

const ending = pageTitle('')

export function shownTitle(documentTitle: string): string {
  if (documentTitle === messages.brand) return ''
  return documentTitle.endsWith(ending) ? documentTitle.slice(0, -ending.length) : documentTitle
}

function watchTitle(onChange: () => void): () => void {
  const observer = new MutationObserver(onChange)
  observer.observe(document.head, { subtree: true, childList: true, characterData: true })
  return () => observer.disconnect()
}

export function useDocumentTitle(pathname: string): string {
  useLayoutEffect(() => {
    if (pathname) document.title = messages.brand
  }, [pathname])
  return shownTitle(
    useSyncExternalStore(
      watchTitle,
      () => document.title,
      () => messages.brand,
    ),
  )
}

export function keyboardHeight(
  windowHeight: number,
  viewport: { height: number; offsetTop: number; scale: number },
): number {
  if (viewport.scale > 1.01) return 0
  const covered = Math.round(windowHeight - viewport.height - viewport.offsetTop)
  return covered > 80 ? covered : 0
}

export type BarKind = 'app' | 'page' | 'none'

export function drawsSolidGlass(userAgent: string): boolean {
  return /android/i.test(userAgent)
}

export function usePhoneDocument(bar: BarKind): void {
  useLayoutEffect(() => {
    const root = document.documentElement
    root.dataset.frame = 'phone'
    if (drawsSolidGlass(navigator.userAgent)) root.dataset.glass = 'solid'
    return () => {
      delete root.dataset.frame
      delete root.dataset.glass
    }
  }, [])

  useLayoutEffect(() => {
    const root = document.documentElement
    root.dataset.bar = bar
    return () => {
      delete root.dataset.bar
    }
  }, [bar])

  useEffect(() => watchSheetDrag(), [])
}

export function useKeyboardOpen(): boolean {
  const [open, setOpen] = useState(false)
  useEffect(() => {
    const viewport = window.visualViewport
    if (!viewport) return
    const root = document.documentElement
    const measure = () => {
      const height = keyboardHeight(window.innerHeight, viewport)
      root.style.setProperty('--phone-keyboard', `${height}px`)
      setOpen(height > 0)
    }
    measure()
    viewport.addEventListener('resize', measure)
    viewport.addEventListener('scroll', measure)
    return () => {
      viewport.removeEventListener('resize', measure)
      viewport.removeEventListener('scroll', measure)
      root.style.removeProperty('--phone-keyboard')
    }
  }, [])
  return open
}
