import { createContext, useContext } from 'react'
import { WifiSlashIcon } from './icons.js'

export const HoldContext = createContext<string | null>(null)

export const useHold = (): string | null => useContext(HoldContext)

export function HoldNote() {
  const reason = useHold()
  if (!reason) return null
  return (
    <p className="e-hold" role="status">
      <WifiSlashIcon weight="bold" aria-hidden="true" />
      {reason}
    </p>
  )
}
