import type { ReactNode } from 'react'
import { useFrameTitle } from './frame-title.js'

export function ModelHead({
  eyebrow,
  title,
  summary,
  actions,
  pending = false,
}: {
  eyebrow?: ReactNode
  title: ReactNode
  summary?: ReactNode
  actions?: ReactNode
  pending?: boolean
}) {
  const shownAbove = useFrameTitle()(title)
  const line = pending ? <i className="sk-bone e-model-summary-bone" aria-hidden="true" /> : summary
  if (shownAbove && !line && !actions) return null
  return (
    <header className="e-model-head">
      {eyebrow && !shownAbove ? <p className="e-model-eyebrow">{eyebrow}</p> : null}
      {shownAbove ? null : <h2 className="e-model-title">{title}</h2>}
      {line || actions ? (
        <div className="e-model-row">
          {line ? <p className="e-model-summary">{line}</p> : <span />}
          {actions ? <div className="e-model-actions">{actions}</div> : null}
        </div>
      ) : null}
    </header>
  )
}
