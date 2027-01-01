import { useState } from 'react'
import {
  type EvidenceSourceId,
  type EvidenceSourcesView,
  evidenceSources,
  type saveEvidenceSources,
} from './api.js'

export type SourcesScope = 'company' | 'team'

export function useSources({
  view,
  scope,
  onSave,
  onSaved,
}: {
  view: EvidenceSourcesView
  scope: SourcesScope
  onSave: typeof saveEvidenceSources
  onSaved: (view: EvidenceSourcesView) => void
}) {
  const [state, setState] = useState<'idle' | 'busy' | 'failed'>('idle')
  const team = scope === 'team' ? view.team : null
  const inherits = scope === 'team' && team?.sources === null
  const chosen = scope === 'team' ? (team?.sources ?? view.company.sources) : view.company.sources
  const editable = scope === 'company' ? view.company.editable : team !== null
  const save = async (sources: EvidenceSourceId[] | null) => {
    setState('busy')
    try {
      onSaved(await onSave(scope, sources))
      setState('idle')
    } catch {
      setState('failed')
    }
  }
  return {
    failed: state === 'failed',
    inherits,
    chosen,
    locked: !editable || inherits,
    toggle(source: EvidenceSourceId, on: boolean) {
      if (state === 'busy') return
      void save(evidenceSources.filter((item) => (item === source ? on : chosen.includes(item))))
    },
    choose(choice: 'inherit' | 'own') {
      if (state === 'busy' || (choice === 'inherit') === inherits) return
      void save(choice === 'inherit' ? null : [...view.company.sources])
    },
  }
}
