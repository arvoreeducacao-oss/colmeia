import { type FormEvent, useId, useState } from 'react'
import { Button } from '../../ui/button.js'
import { Dialog } from '../../ui/dialog.js'
import { WarningCircleIcon } from '../../ui/icons.js'
import { Input } from '../../ui/input.js'
import { Select } from '../../ui/select.js'
import { askFeedback, type Mine, offerFeedback } from './api.js'
import { feedbackMessages } from './messages.js'

const t = feedbackMessages.start

export type StartMode = 'ask' | 'offer'

export function StartForm({
  mode,
  people,
  person = null,
  onClose,
  onSaved,
}: {
  mode: StartMode
  people: Mine['people']
  person?: { id: string; name: string } | null
  onClose: () => void
  onSaved: (mine: Mine) => void
}) {
  const id = useId()
  const copy = t[mode]
  const [personId, setPersonId] = useState(person?.id ?? null)
  const [topic, setTopic] = useState('')
  const [state, setState] = useState<'idle' | 'busy' | 'missing' | 'failed'>('idle')
  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (state === 'busy') return
    if (!personId) {
      setState('missing')
      return
    }
    setState('busy')
    try {
      onSaved(await (mode === 'ask' ? askFeedback : offerFeedback)(personId, topic.trim()))
    } catch {
      setState('failed')
    }
  }
  return (
    <form className="fb-start" onSubmit={(event) => void submit(event)}>
      {person ? (
        <p className="fb-to">
          <span>{copy.person}</span>
          {person.name}
        </p>
      ) : (
        <Select
          label={copy.person}
          placeholder={t.placeholder}
          options={people.map(({ id: value, name: label }) => ({ value, label }))}
          value={personId}
          searchable
          error={state === 'missing' ? t.missing : undefined}
          onChange={(value) => {
            setPersonId(value)
            setState('idle')
          }}
        />
      )}
      <label className="e-field" htmlFor={`${id}-topic`}>
        <span className="e-label">{t.topic}</span>
        <Input
          id={`${id}-topic`}
          value={topic}
          maxLength={200}
          placeholder={t.topicHint}
          onChange={(event) => setTopic(event.target.value)}
        />
      </label>
      <p className="fb-note">{copy.readers}</p>
      {state === 'failed' ? (
        <p className="fb-problem" role="alert">
          <WarningCircleIcon aria-hidden="true" />
          {t.failed}
        </p>
      ) : null}
      <div className="fb-start-actions">
        <Button variant="quiet" onClick={onClose}>
          {t.cancel}
        </Button>
        <Button type="submit" variant="primary" aria-busy={state === 'busy'}>
          {state === 'busy' ? copy.busy : copy.submit}
        </Button>
      </div>
    </form>
  )
}

export function StartDialog({
  mode,
  people,
  onClose,
  onSaved,
}: {
  mode: StartMode | null
  people: Mine['people']
  onClose: () => void
  onSaved: (mine: Mine) => void
}) {
  const copy = t[mode ?? 'ask']
  return (
    <Dialog open={mode !== null} title={copy.title} description={copy.text} onClose={onClose}>
      {mode ? <StartForm key={mode} mode={mode} people={people} onClose={onClose} onSaved={onSaved} /> : null}
    </Dialog>
  )
}
