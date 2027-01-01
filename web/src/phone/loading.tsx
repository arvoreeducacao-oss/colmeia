import type { ReactNode } from 'react'

export function PhoneLoading({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div role="status" aria-live="polite" aria-busy="true">
      <span className="e-visually-hidden">{label}</span>
      {children}
    </div>
  )
}
