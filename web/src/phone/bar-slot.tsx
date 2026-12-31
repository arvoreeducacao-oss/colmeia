import { createContext, type ReactNode, useContext } from 'react'
import { createPortal } from 'react-dom'

export const BarSlotContext = createContext<HTMLElement | null | undefined>(undefined)

export function BarSlot({ children }: { children: ReactNode }) {
  const slot = useContext(BarSlotContext)
  if (slot === undefined) return children
  return slot ? createPortal(children, slot) : null
}
