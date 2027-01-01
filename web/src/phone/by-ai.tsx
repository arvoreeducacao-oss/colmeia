import type { ReactNode } from 'react'
import { AiMark } from '../ui/ai.js'

export function ByAi({ children }: { children: ReactNode }) {
  return (
    <span className="phn-ai">
      <AiMark />
      {children}
    </span>
  )
}
