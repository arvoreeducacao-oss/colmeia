import { CaretRight, X } from '@phosphor-icons/react'
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import type { OfficeMap } from '../../../../src/org/office.js'
import { interpolate, plural } from '../../i18n/format.js'
import { PageHeader } from '../../shell/page-header.js'
import { Avatar } from '../../ui/avatar.js'
import { SearchIcon } from '../../ui/bar-icons.js'
import { Bone } from '../../ui/bone.js'
import { messages } from './messages.js'
import { type OfficeResult, searchOffice } from './office-search.js'
import { type OfficeSheet, sheetPath } from './office-sheet.js'
import { WithOffice } from './phone-office-data.js'
import { phoneOfficeMessages } from './phone-office-messages.js'
import type { RoomStates } from './room-agenda.js'

const text = messages.office
const t = phoneOfficeMessages.find

type Found = { sheet: OfficeSheet; title: string; detail: string; person?: { id: string; name: string } }

export function foundOf(result: OfficeResult, states: RoomStates): Found {
  if (result.kind === 'person') {
    const { person, desk, floor } = result
    const seat = interpolate(text.desk, { label: desk.label })
    return {
      sheet: { kind: 'desk', id: desk.id },
      title: person.name,
      detail: [person.teamName, seat, floor.name].filter(Boolean).join(', '),
      person,
    }
  }
  const { room, floor } = result
  return {
    sheet: { kind: 'room', id: room.id },
    title: room.name,
    detail: [states.get(room.id)?.label, floor.name].filter(Boolean).join(', '),
  }
}

function Group({ title, found }: { title: string; found: readonly Found[] }) {
  if (found.length === 0) return null
  const id = `pho-found-${found[0]?.sheet.kind}`
  const people = found[0]?.sheet.kind === 'desk'
  return (
    <section className="phn-group" aria-labelledby={id}>
      <h2 className="phn-group-title" id={id}>
        {title}
        <span className="phn-group-count">{found.length}</span>
      </h2>
      <ul className={people ? 'phn-rows with-photos' : 'phn-rows'}>
        {found.map(({ sheet, title: name, detail, person }) => (
          <li key={sheet.id}>
            <Link className="phn-row" to={sheetPath(sheet)} replace>
              {person ? <Avatar name={person.name} personId={person.id} /> : null}
              <span className="phn-row-text">
                <span className="phn-row-title">{name}</span>
                <span className="phn-row-detail">
                  <span className="phn-cut">{detail}</span>
                </span>
              </span>
              <CaretRight className="phn-row-go" weight="bold" aria-hidden="true" />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}

export function SearchResults({ map, states, query }: { map: OfficeMap; states: RoomStates; query: string }) {
  const wanted = query.trim()
  if (!wanted) return null
  const results = searchOffice(map, wanted)
  const found = (kind: OfficeResult['kind']) =>
    results.filter((result) => result.kind === kind).map((result) => foundOf(result, states))
  return (
    <>
      <p className="e-visually-hidden" role="status">
        {plural(results.length, text.results)}
      </p>
      {results.length === 0 ? (
        <section className="phn-trouble">
          <SearchIcon weight="bold" aria-hidden="true" />
          <h2>{interpolate(t.none, { query: wanted })}</h2>
          <p>{t.noneHint}</p>
        </section>
      ) : null}
      <Group title={t.people} found={found('person')} />
      <Group title={t.rooms} found={found('room')} />
    </>
  )
}

function SearchBones() {
  return (
    <div role="status" aria-live="polite" aria-busy="true">
      <span className="e-visually-hidden">{text.loading}</span>
      <div className="phn-bones" aria-hidden="true">
        <span className="phn-group-title">
          <Bone width="76px" height={14} />
        </span>
        {['46%', '34%'].map((width) => (
          <div className="phn-row" key={width}>
            <Bone className="phn-bone-photo" />
            <span className="phn-row-text">
              <Bone width={width} height={15} />
              <Bone width="58%" height={11} />
            </span>
          </div>
        ))}
      </div>
    </div>
  )
}

export function PhoneOfficeSearchPage() {
  const [query, setQuery] = useState('')
  const field = useRef<HTMLInputElement>(null)
  useEffect(() => field.current?.focus(), [])
  return (
    <div className="pho-search">
      <PageHeader title={t.title} />
      <search className="pho-field">
        <SearchIcon weight="bold" aria-hidden="true" />
        <input
          ref={field}
          type="search"
          enterKeyHint="search"
          autoComplete="off"
          aria-label={t.title}
          placeholder={t.title}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') event.currentTarget.blur()
          }}
        />
        {query ? (
          <button
            type="button"
            aria-label={t.clear}
            onClick={() => {
              setQuery('')
              field.current?.focus()
            }}
          >
            <X weight="bold" aria-hidden="true" />
          </button>
        ) : null}
      </search>
      <WithOffice bones={query ? <SearchBones /> : null}>
        {({ map, rooms }) => <SearchResults map={map} states={rooms.states} query={query} />}
      </WithOffice>
    </div>
  )
}
