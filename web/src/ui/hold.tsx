import { WifiSlash } from '@phosphor-icons/react'
import { createContext, useContext } from 'react'

export const HoldContext = createContext<string | null>(null)

export const useHold = (): string | null => useContext(HoldContext)

export function HoldNote() {
  const reason = useHold()
  if (!reason) return null
  return (
    <p className="e-hold" role="status">
      <WifiSlash weight="bold" aria-hidden="true" />
      {reason}
    </p>
  )
}
