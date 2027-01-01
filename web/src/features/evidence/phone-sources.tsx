import { useId, useState } from 'react'
import { useResource } from '../../api/use-resource.js'
import { haptic } from '../../phone/app-bridge.js'
import { HelpSheet } from '../../phone/help-sheet.js'
import { PhoneLoading } from '../../phone/loading.js'
import { PhoneGroup, PhoneRow } from '../../phone/rows.js'
import { PhoneTrouble } from '../../phone/trouble.js'
import { PageHeader } from '../../shell/page-header.js'
import { Bone } from '../../ui/bone.js'
import { Checkbox } from '../../ui/checkbox.js'
import { RadioGroup } from '../../ui/radio-group.js'
import { StatusDot } from '../../ui/status-dot.js'
import { type EvidenceSourcesView, evidenceSources, loadEvidenceSources, saveEvidenceSources } from './api.js'
import { messages as t } from './messages.js'
import { useSources } from './use-sources.js'
import './phone-sources.css'

export function sourcesLine(view: EvidenceSourcesView): string {
  const own = view.team?.sources
  if (!own) return t.inherited
  return own.length > 0 ? own.map((source) => t.sources[source].name).join(', ') : t.none
}

export function SourcesRow({ to }: { to: string }) {
  const resource = useResource(loadEvidenceSources)
  if (resource.status !== 'ready' || !resource.data.team) return null
  return <PhoneRow title={t.title} detail={sourcesLine(resource.data)} to={to} />
}

export function TeamSources({
  view,
  onSave = saveEvidenceSources,
  onSaved,
}: {
  view: EvidenceSourcesView
  onSave?: typeof saveEvidenceSources
  onSaved: (view: EvidenceSourcesView) => void
}) {
  const id = useId()
  const { failed, inherits, chosen, locked, toggle, choose } = useSources({
    view,
    scope: 'team',
    onSave,
    onSaved,
  })
  const shown = evidenceSources.filter((source) => !locked || chosen.includes(source))
  return (
    <>
      <div className="phn-intro">
        <p>{t.lead.team}</p>
      </div>
      <PhoneGroup
        id={`${id}-choice`}
        title={t.teamChoice.label}
        aside={<HelpSheet label={t.title} text={t.help} />}
      >
        <div className="evp-choice">
          <RadioGroup
            label={t.teamChoice.label}
            hideLabel
            className="phn-options"
            options={[
              { value: 'inherit', label: t.teamChoice.inherit },
              { value: 'own', label: t.teamChoice.own },
            ]}
            value={inherits ? 'inherit' : 'own'}
            onChange={(next) => {
              haptic('pick')
              choose(next === 'inherit' ? 'inherit' : 'own')
            }}
          />
          {failed ? (
            <p className="evp-problem" role="alert">
              {t.failed}
            </p>
          ) : null}
        </div>
      </PhoneGroup>
      <ul className="evp-sources" aria-label={t.title}>
        {shown.map((source) => (
          <li key={source}>
            {locked ? (
              <span className="evp-name">{t.sources[source].name}</span>
            ) : (
              <Checkbox
                className="evp-check"
                checked={chosen.includes(source)}
                onChange={(on) => {
                  haptic('pick')
                  toggle(source, on)
                }}
                aria-describedby={`${id}-${source}`}
              >
                {t.sources[source].name}
              </Checkbox>
            )}
            <span id={`${id}-${source}`} className="evp-text">
              {t.sources[source].text}
            </span>
            {view.available[source] ? null : (
              <span className="evp-text evp-state">
                <StatusDot status="idle" />
                {t.notLinked}
              </span>
            )}
          </li>
        ))}
      </ul>
    </>
  )
}

export function PhoneEvidenceSources() {
  const resource = useResource(loadEvidenceSources)
  const [saved, setSaved] = useState<EvidenceSourcesView | null>(null)
  return (
    <>
      <PageHeader title={t.title} />
      {resource.status === 'ready' ? (
        <TeamSources view={saved ?? resource.data} onSaved={setSaved} />
      ) : resource.status === 'error' ? (
        <PhoneTrouble {...t.failure} onRetry={() => resource.retry?.()} />
      ) : (
        <PhoneLoading label={t.loading}>
          <div className="phn-bones" aria-hidden="true">
            {['62%', '48%', '56%', '44%'].map((width) => (
              <div key={width} className="phn-row">
                <span className="phn-row-text">
                  <Bone width={width} height={15} />
                </span>
              </div>
            ))}
          </div>
        </PhoneLoading>
      )}
    </>
  )
}
