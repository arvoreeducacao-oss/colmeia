import { useState } from 'react'
import type { Resource } from '../../api/use-resource.js'
import { interpolate } from '../../i18n/format.js'
import { haptic } from '../../phone/app-bridge.js'
import { PhoneLoading } from '../../phone/loading.js'
import { PhoneSearch } from '../../phone/search.js'
import { PhoneTrouble } from '../../phone/trouble.js'
import { Avatar } from '../../ui/avatar.js'
import { Bone } from '../../ui/bone.js'
import { Button } from '../../ui/button.js'
import { Dialog } from '../../ui/dialog.js'
import { HoldNote } from '../../ui/hold.js'
import { matches } from '../../ui/listbox.js'
import { RadioGroup } from '../../ui/radio-group.js'
import { type PlanCandidate, requestPlan } from './api.js'
import { developmentMessages } from './messages.js'
import { createError } from './new-plan.js'

const text = developmentMessages.list.create
const t = developmentMessages.phone.team
const searchFrom = 9

function PersonLabel({ person }: { person: PlanCandidate }) {
  return (
    <span className="dp-person">
      <Avatar name={person.name} personId={person.id} />
      <span className="phn-row-text">
        <span className="phn-row-title">{person.name}</span>
        {person.positionTitle ? <span className="phn-row-detail">{person.positionTitle}</span> : null}
      </span>
    </span>
  )
}

export function PhoneNewPlan({
  candidates,
  initialPersonId,
  onCreated,
}: {
  candidates: readonly PlanCandidate[]
  initialPersonId: string | null
  onCreated: (person: PlanCandidate) => void
}) {
  const [personId, setPersonId] = useState(initialPersonId)
  const [query, setQuery] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  if (candidates.length === 0) return <p className="phn-sheet-text">{text.none}</p>
  const searching = candidates.length >= searchFrom
  const shown = candidates.filter(({ name }) => !searching || matches(name, query))
  const person = shown.find(({ id }) => id === personId)
  const create = async () => {
    if (busy) return
    if (!person) {
      haptic('wrong')
      setError(text.pick)
      return
    }
    setBusy(true)
    setError(null)
    try {
      await requestPlan(person.id)
      onCreated(person)
    } catch (caught) {
      haptic('wrong')
      setError(createError(caught))
      setBusy(false)
    }
  }
  return (
    <>
      {searching ? (
        <PhoneSearch label={developmentMessages.list.filters.search} value={query} onChange={setQuery} />
      ) : null}
      <RadioGroup
        label={text.person}
        className="phn-options dp-people"
        options={shown.map((candidate) => ({
          value: candidate.id,
          label: <PersonLabel person={candidate} />,
        }))}
        value={person?.id ?? null}
        disabled={busy}
        onChange={(next) => {
          haptic('pick')
          setPersonId(next)
          setError(null)
        }}
      />
      {shown.length === 0 ? (
        <p className="phn-sheet-text" role="status">
          {interpolate(t.noMatch, { query: query.trim() })}
        </p>
      ) : null}
      <div className="phn-sheet-actions dp-create">
        <HoldNote />
        {error ? (
          <p className="e-field-error" role="alert">
            {error}
          </p>
        ) : null}
        <Button variant="primary" sends aria-busy={busy} onClick={() => void create()}>
          {busy ? text.busy : text.submit}
        </Button>
      </div>
    </>
  )
}

export function NewPlanSheet({
  asking,
  candidates,
  onClose,
  onCreated,
}: {
  asking: { personId: string | null } | null
  candidates: Resource<readonly PlanCandidate[]>
  onClose: () => void
  onCreated: (person: PlanCandidate) => void
}) {
  return (
    <Dialog open={asking !== null} onClose={onClose} title={text.title} description={text.description}>
      {candidates.status === 'loading' ? (
        <PhoneLoading label={text.loading}>
          <div className="dp-people-bones" aria-hidden="true">
            {['52%', '44%'].map((width) => (
              <div key={width} className="dp-person">
                <Bone className="phn-bone-photo" />
                <Bone width={width} height={15} />
              </div>
            ))}
          </div>
        </PhoneLoading>
      ) : null}
      {candidates.status === 'error' ? (
        <PhoneTrouble {...t.peopleError} onRetry={() => candidates.retry?.()} />
      ) : null}
      {candidates.status === 'ready' && asking ? (
        <PhoneNewPlan candidates={candidates.data} initialPersonId={asking.personId} onCreated={onCreated} />
      ) : null}
    </Dialog>
  )
}
