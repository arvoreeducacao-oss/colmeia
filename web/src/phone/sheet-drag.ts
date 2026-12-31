import { haptic } from './app-bridge.js'

export const sheetHead = '.e-dialog > .e-dialog-head'
const closeButton = '.e-dialog-close'

const farEnough = 96
const flick = { distance: 24, speed: 0.5 }

export function closesSheet(distance: number, elapsedMs: number): boolean {
  if (distance >= farEnough) return true
  return distance >= flick.distance && distance / Math.max(1, elapsedMs) >= flick.speed
}

type Drag = { sheet: HTMLElement; startY: number; startedAt: number; distance: number }

export function watchSheetDrag(doc: Document = document): () => void {
  let drag: Drag | null = null

  const settle = (sheet: HTMLElement) => {
    sheet.style.transition = 'translate 200ms var(--cera-ease-out)'
    sheet.style.translate = ''
  }

  const start = (event: TouchEvent) => {
    const touch = event.touches[0]
    const target = event.target
    if (!touch || event.touches.length > 1 || !(target instanceof Element)) return
    if (target.closest(closeButton)) return
    const sheet = target.closest(sheetHead)?.parentElement
    if (sheet) drag = { sheet, startY: touch.clientY, startedAt: event.timeStamp, distance: 0 }
  }

  const move = (event: TouchEvent) => {
    const touch = event.touches[0]
    if (!drag || !touch) return
    drag.distance = Math.max(0, touch.clientY - drag.startY)
    drag.sheet.style.transition = 'none'
    drag.sheet.style.translate = `0 ${drag.distance}px`
  }

  const end = (event: TouchEvent) => {
    if (!drag) return
    const { sheet, distance, startedAt } = drag
    drag = null
    if (distance === 0) return
    const close = sheet.querySelector<HTMLElement>(closeButton)
    if (!close || !closesSheet(distance, event.timeStamp - startedAt)) return settle(sheet)
    haptic('tap')
    close.click()
    setTimeout(() => {
      if (sheet.isConnected) settle(sheet)
    }, 400)
  }

  const cancel = () => {
    if (drag) settle(drag.sheet)
    drag = null
  }

  doc.addEventListener('touchstart', start, { passive: true })
  doc.addEventListener('touchmove', move, { passive: true })
  doc.addEventListener('touchend', end)
  doc.addEventListener('touchcancel', cancel)
  return () => {
    doc.removeEventListener('touchstart', start)
    doc.removeEventListener('touchmove', move)
    doc.removeEventListener('touchend', end)
    doc.removeEventListener('touchcancel', cancel)
  }
}
