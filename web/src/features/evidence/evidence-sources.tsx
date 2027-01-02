import { useId, useState } from 'react'
import { useResource } from '../../api/use-resource.js'
import { Checkbox } from '../../ui/checkbox.js'
import { ChoiceGroup } from '../../ui/choice-group.js'
import { HelpTip } from '../../ui/help-tip.js'
import { WarningCircleIcon } from '../../ui/icons.js'
import { ResourceView } from '../../ui/resource-view.js'
import { StatusDot } from '../../ui/status-dot.js'
import { type EvidenceSourcesView, evidenceSources, loadEvidenceSources, saveEvidenceSources } from './api.js'
import { messages as t } from './messages.js'
import { type SourcesScope, useSources } from './use-sources.js'
import './evidence.css'

export function EvidenceSourcesCard({
  view,
  scope,
  onSave = saveEvidenceSources,
  onSaved,
}: {
  view: EvidenceSourcesView
  scope: SourcesScope
  onSave?: typeof saveEvidenceSources
  onSaved: (view: EvidenceSourcesView) => void
}) {
  const titleId = useId()
  const { failed, inherits, chosen, locked, toggle, choose } = useSources({ view, scope, onSave, onSaved })
  return (
    <section className="e-card ev-sources" aria-labelledby={titleId}>
      <header className="ev-sources-head">
        <h2 id={titleId} className="ev-sources-title">
          {t.title}
          <HelpTip label={t.title} text={t.help} />
        </h2>
        <p className="e-muted">{t.lead[scope]}</p>
      </header>
      {scope === 'team' ? (
        <div className="ev-sources-choice">
          <ChoiceGroup
            label={t.teamChoice.label}
            choices={[
              { id: 'inherit', label: t.teamChoice.inherit },
              { id: 'own', label: t.teamChoice.own },
            ]}
            value={inherits ? 'inherit' : 'own'}
            onChange={choose}
          />
        </div>
      ) : null}
      <ul className="ev-sources-list">
        {evidenceSources
          .filter((source) => !locked || chosen.includes(source))
          .map((source) => (
            <li key={source} className="ev-source">
              {locked ? (
                <span className="ev-source-name">{t.sources[source].name}</span>
              ) : (
                <Checkbox
                  checked={chosen.includes(source)}
                  onChange={(on) => toggle(source, on)}
                  aria-describedby={`${titleId}-${source}`}
                >
                  {t.sources[source].name}
                </Checkbox>
              )}
              <span id={`${titleId}-${source}`} className="ev-source-text e-muted">
                {t.sources[source].text}
              </span>
              {view.available[source] ? null : (
                <span className="ev-source-state">
                  <StatusDot status="idle" />
                  {t.notLinked}
                </span>
              )}
            </li>
          ))}
      </ul>
      {failed ? (
        <p className="ev-sources-problem" role="alert">
          <WarningCircleIcon aria-hidden="true" />
          {t.failed}
        </p>
      ) : null}
    </section>
  )
}

export function EvidenceSources({ scope }: { scope: SourcesScope }) {
  const resource = useResource(loadEvidenceSources)
  const [saved, setSaved] = useState<EvidenceSourcesView | null>(null)
  return (
    <ResourceView resource={resource} loading={t.loading} shape="form" rows={2} error={t.failure}>
      {(view) => {
        const shown = saved ?? view
        if (scope === 'team' && !shown.team) return null
        return <EvidenceSourcesCard view={shown} scope={scope} onSaved={setSaved} />
      }}
    </ResourceView>
  )
}
