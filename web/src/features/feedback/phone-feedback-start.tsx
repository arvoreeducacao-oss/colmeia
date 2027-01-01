import { CaretDown, Check, SlackLogo } from '@phosphor-icons/react'
import { type FormEvent, useCallback, useId, useMemo, useState } from 'react'
import { Navigate, useSearchParams } from 'react-router'
import { announceChange, useResource } from '../../api/use-resource.js'
import { interpolate } from '../../i18n/format.js'
import { haptic } from '../../phone/app-bridge.js'
import { usePhoneNotice } from '../../phone/frame.js'
import { useGoBack } from '../../phone/go-back.js'
import { PhoneGroup } from '../../phone/rows.js'
import { PhoneSearch } from '../../phone/search.js'
import { PhoneTrouble } from '../../phone/trouble.js'
import { leadsSomeone, type Session } from '../../session/session.js'
import { useSession } from '../../session/session-context.js'
import { PageHeader } from '../../shell/page-header.js'
import { Avatar } from '../../ui/avatar.js'
import { Button } from '../../ui/button.js'
import { Dialog } from '../../ui/dialog.js'
import { Textarea } from '../../ui/input.js'
import { RadioGroup } from '../../ui/radio-group.js'
import { loadMyTeam } from '../people/load.js'
import { FormBones } from '../people/phone-team-form.js'
import { askFeedback, loadMine, type Mine, offerFeedback, type PersonBrief } from './api.js'
import { feedbackRoute } from './feedback-routes.js'
import { feedbackMessages } from './messages.js'
import { groupPeople, startNotice } from './phone-feedback-state.js'
import type { StartMode } from './start-dialog.js'

const t = feedbackMessages.start
const own = feedbackMessages.phone

function PeopleGroup({
  id,
  title,
  people,
  chosenId,
  onPick,
}: {
  id: string
  title: string
  people: readonly PersonBrief[]
  chosenId: string | null
  onPick: (person: PersonBrief) => void
}) {
  if (people.length === 0) return null
  return (
    <PhoneGroup id={id} title={title}>
      <ul className="phn-rows with-photos">
        {people.map((person) => {
          const on = person.id === chosenId
          return (
            <li key={person.id}>
              <button type="button" className="phn-row" aria-pressed={on} onClick={() => onPick(person)}>
                <Avatar name={person.name} personId={person.id} />
                <span className="phn-row-text">
                  <span className="phn-row-title">{person.name}</span>
                </span>
                {on ? <Check className="fk-on" weight="bold" aria-hidden="true" /> : null}
              </button>
            </li>
          )
        })}
      </ul>
    </PhoneGroup>
  )
}

export function PeopleList({
  people,
  nearIds,
  chosenId,
  onPick,
}: {
  people: readonly PersonBrief[]
  nearIds: ReadonlySet<string>
  chosenId: string | null
  onPick: (person: PersonBrief) => void
}) {
  const [query, setQuery] = useState('')
  const { near, others } = groupPeople(people, nearIds, query)
  return (
    <div className="fk-people">
      <div className="fk-people-find">
        <PhoneSearch label={own.find} value={query} onChange={setQuery} />
      </div>
      <PeopleGroup id="fk-near" title={own.near} people={near} chosenId={chosenId} onPick={onPick} />
      <PeopleGroup
        id="fk-others"
        title={near.length > 0 ? own.others : feedbackMessages.everyone}
        people={others}
        chosenId={chosenId}
        onPick={onPick}
      />
      {near.length + others.length === 0 ? (
        <p className="fk-none" role="status">
          {interpolate(own.nobody, { text: query.trim() })}
        </p>
      ) : null}
    </div>
  )
}

export function StartFeedbackForm({
  initialMode,
  people,
  nearIds,
  initialPersonId = null,
  onSent,
}: {
  initialMode: StartMode
  people: readonly PersonBrief[]
  nearIds: ReadonlySet<string>
  initialPersonId?: string | null
  onSent: (mine: Mine, mode: StartMode, person: PersonBrief) => void
}) {
  const id = useId()
  const [mode, setMode] = useState(initialMode)
  const [person, setPerson] = useState(people.find((item) => item.id === initialPersonId) ?? null)
  const [topic, setTopic] = useState('')
  const [choosing, setChoosing] = useState(false)
  const [state, setState] = useState<'idle' | 'busy' | 'missing' | 'failed'>('idle')
  const copy = t[mode]
  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (state === 'busy') return
    if (!person) {
      haptic('wrong')
      setState('missing')
      return
    }
    setState('busy')
    try {
      onSent(await (mode === 'ask' ? askFeedback : offerFeedback)(person.id, topic.trim()), mode, person)
    } catch {
      haptic('wrong')
      setState('failed')
    }
  }
  return (
    <form className="phn-form" noValidate onSubmit={(event) => void submit(event)}>
      <RadioGroup
        label={own.mode}
        hideLabel
        look="plain"
        className="phn-seg is-wide"
        options={[
          { value: 'ask', label: own.ask },
          { value: 'offer', label: own.offer },
        ]}
        value={mode}
        onChange={(next) => {
          haptic('pick')
          setMode(next)
        }}
      />
      <div className="e-field">
        <span className="e-label" id={`${id}-who`}>
          {copy.person}
        </span>
        <button
          type="button"
          className="phn-pick"
          aria-haspopup="dialog"
          aria-labelledby={`${id}-who ${id}-chosen`}
          aria-describedby={state === 'missing' ? `${id}-missing` : undefined}
          data-missing={state === 'missing' || undefined}
          onClick={() => {
            haptic('tap')
            setChoosing(true)
          }}
        >
          <span id={`${id}-chosen`} className={person ? 'phn-cut' : 'phn-cut is-empty'}>
            {person?.name ?? t.placeholder}
          </span>
          <CaretDown weight="bold" aria-hidden="true" />
        </button>
        {state === 'missing' ? (
          <span className="e-field-error" id={`${id}-missing`} role="alert">
            {t.missing}
          </span>
        ) : null}
      </div>
      <label className="e-field" htmlFor={`${id}-topic`}>
        <span className="e-label">
          {own.topic} <small>{own.optional}</small>
        </span>
        <Textarea
          id={`${id}-topic`}
          rows={3}
          maxLength={200}
          placeholder={t.topicHint}
          value={topic}
          onChange={(event) => setTopic(event.target.value)}
        />
      </label>
      <p className="phn-form-note">{`${copy.text} ${copy.readers}`}</p>
      <div className="phn-send">
        {state === 'failed' ? (
          <p className="e-field-error" role="alert">
            {t.failed}
          </p>
        ) : null}
        <Button type="submit" variant="primary" sends aria-busy={state === 'busy'}>
          {mode === 'offer' ? <SlackLogo weight="bold" aria-hidden="true" /> : null}
          {state === 'busy' ? copy.busy : copy.submit}
        </Button>
      </div>
      <Dialog open={choosing} onClose={() => setChoosing(false)} title={copy.person} className="fk-sheet">
        <PeopleList
          people={people}
          nearIds={nearIds}
          chosenId={person?.id ?? null}
          onPick={(next) => {
            haptic('pick')
            setPerson(next)
            setState('idle')
            setChoosing(false)
          }}
        />
      </Dialog>
    </form>
  )
}

export async function nearOf(session: Session, signal: AbortSignal): Promise<Set<string>> {
  const leader = session.person.leaderId ? [session.person.leaderId] : []
  if (!leadsSomeone(session)) return new Set(leader)
  const reports = await loadMyTeam(session, signal).then(
    ({ sections }) =>
      sections.filter(({ direct }) => direct).flatMap(({ people }) => people.map(({ id }) => id)),
    () => [],
  )
  return new Set([...leader, ...reports])
}

export function PhoneStartPage({ mode }: { mode: StartMode }) {
  const session = useSession()
  const notify = usePhoneNotice()
  const goBack = useGoBack(feedbackRoute)
  const [params] = useSearchParams()
  const resource = useResource(
    useCallback((signal: AbortSignal) => Promise.all([loadMine(signal), nearOf(session, signal)]), [session]),
  )
  const people = useMemo(
    () =>
      resource.status === 'ready' ? resource.data[0].people.filter(({ id }) => id !== session.person.id) : [],
    [resource, session],
  )
  if (resource.status === 'ready' && !resource.data[0].enabled) return <Navigate replace to={feedbackRoute} />
  return (
    <>
      <PageHeader title={feedbackMessages.title} />
      {resource.status === 'loading' ? <FormBones loading={feedbackMessages.loading} /> : null}
      {resource.status === 'error' ? (
        <PhoneTrouble {...feedbackMessages.failure} onRetry={() => resource.retry?.()} />
      ) : null}
      {resource.status === 'ready' ? (
        <StartFeedbackForm
          initialMode={mode}
          people={people}
          nearIds={resource.data[1]}
          initialPersonId={params.get('person')}
          onSent={(mine, sentMode, person) => {
            haptic('done')
            notify(startNotice(mine, sentMode, person, session.person.id))
            announceChange()
            goBack()
          }}
        />
      ) : null}
    </>
  )
}
