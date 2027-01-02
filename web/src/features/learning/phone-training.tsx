import { CaretRight, X } from '@phosphor-icons/react'
import { useEffect, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router'
import { formatCalendarDate, interpolate, plural } from '../../i18n/format.js'
import { haptic } from '../../phone/app-bridge.js'
import { BarSlot } from '../../phone/bar-slot.js'
import { HelpSheet } from '../../phone/help-sheet.js'
import { PhoneTrouble } from '../../phone/trouble.js'
import { pageTitle } from '../../shell/page-header.js'
import { Avatar } from '../../ui/avatar.js'
import { SearchIcon } from '../../ui/bar-icons.js'
import { Bone } from '../../ui/bone.js'
import { RadioGroup } from '../../ui/radio-group.js'
import { StatusDot } from '../../ui/status-dot.js'
import { useReloadable } from '../time/use-reloadable.js'
import { loadTrackPeople, type TrackPeople, type TrainingRecord } from './api.js'
import { messages } from './messages.js'
import { phoneTracksMessages } from './phone-tracks-messages.js'
import { dueText } from './track-view.js'
import {
  filterPeople,
  filters,
  type ProofFilter,
  personCertificateRoute,
  stageCounts,
} from './training-page.js'
import './phone-tracks.css'

const t = messages.proof
const own = phoneTracksMessages
const stageDots = { done: 'ok', in_progress: 'warn', not_started: 'idle' } as const

function stageText(person: TrainingRecord): string {
  return person.stage === 'done' && person.completedOn
    ? interpolate(own.concludedOn, { date: formatCalendarDate(person.completedOn, 'short') })
    : t.stage[person.stage]
}

function PersonRow({ trackId, person }: { trackId: string; person: TrainingRecord }) {
  const inner = (
    <>
      <Avatar name={person.name} personId={person.personId} />
      <span className="phn-row-text">
        <span className="phn-row-title">{person.name}</span>
        <span className="phn-row-detail">
          <StatusDot status={stageDots[person.stage]} />
          {stageText(person)}
        </span>
        {person.privacyDoneOn ? (
          <span className="phn-row-detail">
            {interpolate(own.privacyOn, { date: formatCalendarDate(person.privacyDoneOn, 'short') })}
          </span>
        ) : null}
      </span>
      <span className="tk-amount">{interpolate(t.lessons, { done: person.done, total: person.total })}</span>
    </>
  )
  if (!person.completedOn) return <div className="phn-row">{inner}</div>
  return (
    <Link className="phn-row" to={personCertificateRoute(trackId, person.personId, 'team')}>
      {inner}
      <span className="e-visually-hidden">, {messages.certificate.open}</span>
      <CaretRight className="phn-row-go" weight="bold" aria-hidden="true" />
    </Link>
  )
}

const focusOnOpen = (field: HTMLInputElement | null) => field?.focus()

function Find({ query, onChange }: { query: string | null; onChange: (query: string | null) => void }) {
  if (query === null) {
    return (
      <BarSlot>
        <button
          type="button"
          className="phn-glass"
          aria-label={t.search}
          onClick={() => {
            haptic('tap')
            onChange('')
          }}
        >
          <SearchIcon weight="bold" aria-hidden="true" />
        </button>
      </BarSlot>
    )
  }
  return (
    <BarSlot>
      <div className="phn-bar-fill tk-find">
        <SearchIcon weight="bold" aria-hidden="true" />
        <input
          ref={focusOnOpen}
          type="search"
          aria-label={t.search}
          placeholder={t.search}
          value={query}
          onChange={(event) => onChange(event.target.value)}
        />
        <button type="button" aria-label={own.closeSearch} onClick={() => onChange(null)}>
          <X weight="bold" aria-hidden="true" />
        </button>
      </div>
    </BarSlot>
  )
}

export function PhoneTraining({
  data,
  initialFilter = 'all',
  initialQuery = null,
}: {
  data: TrackPeople
  initialFilter?: ProofFilter
  initialQuery?: string | null
}) {
  const [filter, setFilter] = useState<ProofFilter>(initialFilter)
  const [query, setQuery] = useState(initialQuery)
  const { track, people } = data
  const total = people.length
  const counts = { all: total, ...stageCounts(people) }
  const asked = (query ?? '').trim()
  const rows = filterPeople(people, filter, asked)
  const privacyDone = people.filter((person) => person.privacyDoneOn).length
  const summary = [
    interpolate(t.summary, { done: counts.done, total, verb: plural(counts.done, t.concluded) }),
    ...(track.hasPrivacy ? [interpolate(own.privacyDone, { done: privacyDone, total })] : []),
  ]
  return (
    <>
      <Find query={query} onChange={setQuery} />
      <header className="tk-proof">
        <h2>{track.title}</h2>
        <p>
          {summary.map((line) => `${line}.`).join(' ')}
          <HelpSheet label={t.helpLabel} text={track.hasPrivacy ? `${t.help} ${own.privacyHelp}` : t.help} />
        </p>
        {track.dueOn ? <p>{dueText(track.dueOn)}</p> : null}
      </header>
      <RadioGroup
        className="phn-chips"
        look="plain"
        label={t.filters.label}
        hideLabel
        value={filter}
        onChange={(next) => {
          haptic('pick')
          setFilter(next)
        }}
        options={filters.map((id) => ({
          value: id,
          label: interpolate(own.filter, { label: t.filters[id], count: counts[id] }),
        }))}
      />
      <p className="e-visually-hidden" role="status">
        {asked ? plural(rows.length, t.results) : ''}
      </p>
      {rows.length === 0 ? (
        <p className="tk-text tk-nobody">
          {asked ? interpolate(t.noMatch, { query: asked }) : t.emptyFilter}
        </p>
      ) : (
        <ul className="phn-rows with-photos">
          {rows.map((person) => (
            <li key={person.personId}>
              <PersonRow trackId={track.id} person={person} />
            </li>
          ))}
        </ul>
      )}
      <p className="tk-privacy">{t.team}</p>
    </>
  )
}

export function PhoneTrainingPage() {
  const { trackId = '' } = useParams()
  const [params] = useSearchParams()
  const { resource, reload } = useReloadable(() => loadTrackPeople(trackId, 'team'))
  useEffect(() => {
    document.title = pageTitle(t.title)
  }, [])
  if (resource.status === 'ready') {
    const asked = filters.find((id) => id === params.get('filter'))
    return <PhoneTraining data={resource.data} initialFilter={asked} />
  }
  if (resource.status === 'error') {
    return <PhoneTrouble title={t.loadError} {...messages.failure} onRetry={reload} />
  }
  return (
    <div role="status" aria-live="polite" aria-busy="true">
      <span className="e-visually-hidden">{own.loading.people}</span>
      <div className="phn-bones" aria-hidden="true">
        <div className="tk-proof">
          <Bone width="42%" height={20} />
          <Bone width="70%" height={14} />
        </div>
        <div className="phn-chips">
          {['82px', '118px', '134px'].map((width) => (
            <Bone key={width} width={width} height={44} />
          ))}
        </div>
        {['44%', '52%', '38%', '48%'].map((width) => (
          <div className="phn-row" key={width}>
            <Bone className="phn-bone-photo" />
            <span className="phn-row-text">
              <Bone width={width} height={15} />
              <Bone width="40%" height={11} />
            </span>
          </div>
        ))}
      </div>
    </div>
  )
}
