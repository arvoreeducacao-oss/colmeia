import { X } from '@phosphor-icons/react'
import { useId } from 'react'
import { interpolate } from '../../i18n/format.js'
import { HelpTip } from '../../ui/help-tip.js'
import { WarningCircleIcon } from '../../ui/icons.js'
import { Select } from '../../ui/select.js'
import type { PersonBrief } from './api.js'
import { listeningMessages } from './messages.js'
import { useInvolved } from './report-forms.js'

const t = listeningMessages.involved

export function InvolvedBox({ reportId, initial }: { reportId: string; initial: readonly PersonBrief[] }) {
  const titleId = useId()
  const pickerId = useId()
  const { involved, choices, problem, add, remove } = useInvolved(reportId, initial)
  const options = choices.map((person) => ({ value: person.id, label: person.name }))
  return (
    <section className="e-card ls-card ls-side-box" aria-labelledby={titleId}>
      <h2 id={titleId} className="ls-side-title">
        {t.title}
        <HelpTip label={t.title} text={t.help} align="end" />
      </h2>
      {involved.length === 0 ? (
        <p className="ls-side-hint">{t.none}</p>
      ) : (
        <ul className="ls-involved" aria-label={t.list}>
          {involved.map((person) => (
            <li key={person.id}>
              <b>{person.name}</b>
              <button
                type="button"
                className="ls-involved-remove"
                aria-label={interpolate(t.remove, { name: person.name })}
                onClick={() => void remove(person.id)}
              >
                <X aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <Select
        id={pickerId}
        className="ls-involved-select"
        label={t.addLabel}
        hideLabel
        placeholder={t.addPlaceholder}
        options={options}
        value={null}
        searchable
        size="sm"
        onChange={(personId) => void add(personId)}
      />
      {problem ? (
        <p className="ls-problem" role="alert">
          <WarningCircleIcon aria-hidden="true" />
          {problem}
        </p>
      ) : null}
    </section>
  )
}
