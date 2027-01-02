import { CaretRight } from '@phosphor-icons/react'
import { lazy, type ReactNode, Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { localClock } from '../../../../src/admission/time.js'
import { isFreeDesk, type MapFloor, type OfficeMap, type Room } from '../../../../src/org/office.js'
import type { RoomBooking } from '../../../../src/org/room-booking.js'
import { interpolate, plural } from '../../i18n/format.js'
import { haptic } from '../../phone/app-bridge.js'
import { pageTitle } from '../../shell/page-header.js'
import { OfficeIcon } from '../../ui/bar-icons.js'
import { Bone } from '../../ui/bone.js'
import { Button } from '../../ui/button.js'
import { Dialog } from '../../ui/dialog.js'
import { EmptyState } from '../../ui/empty-state.js'
import { RadioGroup } from '../../ui/radio-group.js'
import { StatusDot } from '../../ui/status-dot.js'
import { useStrip } from '../../ui/strip.js'
import type { DeskPicking } from './floor-plan.js'
import { messages } from './messages.js'
import { findDeskPlace, myDeskPlace } from './my-desk.js'
import { findRoom, floorStats, type OfficeSelection } from './office-search.js'
import { type OfficeSheet, useOfficeSheet } from './office-sheet.js'
import { type OfficeView, readOfficeView, rememberOfficeView } from './office-view.js'
import { BookingSheet, OwnBookings, ReleaseQuestion, releaseQuestion } from './phone-bookings.js'
import { DeskSheet } from './phone-desk-sheet.js'
import { type PhoneOffice, timeZoneOf, WithOffice } from './phone-office-data.js'
import { phoneOfficeMessages } from './phone-office-messages.js'
import { PhonePlan } from './phone-plan.js'
import { floorChoices } from './phone-plan-layout.js'
import { RoomSheet, roomFacts, roomTitle, runningBooking } from './phone-room-sheet.js'
import { quickChoices } from './room-agenda.js'
import type { Rooms } from './use-rooms.js'

const Office3D = lazy(() => import('./office-3d.js'))

const text = messages.office
const t = phoneOfficeMessages

function BookingBones() {
  return (
    <div className="phn-bones" aria-hidden="true">
      <span className="phn-group-title">
        <Bone width="104px" height={14} />
      </span>
      <div className="phn-row">
        <span className="phn-row-text">
          <Bone width="52%" height={15} />
          <Bone width="40%" height={11} />
        </span>
      </div>
    </div>
  )
}

export function OfficeBones() {
  return (
    <div role="status" aria-live="polite" aria-busy="true">
      <span className="e-visually-hidden">{text.loading}</span>
      <div className="phn-bones" aria-hidden="true">
        <div className="pho-top">
          <Bone className="pho-bone-floors" height={44} />
          <Bone className="pho-bone-scene" height={44} />
        </div>
        <Bone className="pho-bone-plan" height={266} />
        <div className="pho-bone-legend">
          <Bone width="72%" height={12} />
        </div>
        {['104px', '136px'].map((title) => (
          <div key={title}>
            <span className="phn-group-title">
              <Bone width={title} height={14} />
            </span>
            <div className="phn-row">
              <span className="phn-row-text">
                <Bone width="52%" height={15} />
                <Bone width="40%" height={11} />
              </span>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

export function Legend({
  floor,
  viewerId,
  note,
}: {
  floor: MapFloor
  viewerId: string
  note: string | undefined
}) {
  const desks = floor.islands.flatMap((island) => island.desks)
  const { taken } = floorStats(floor)
  if (desks.length === 0 && !note) return null
  const reserved = desks.some((desk) => !desk.person && !isFreeDesk(desk))
  const mine = desks.some((desk) => desk.person?.id === viewerId)
  const keys = [
    ['free', desks.length > 0],
    ['taken', desks.length > 0],
    ['reserved', reserved],
    ['mine', mine],
  ] as const
  return (
    <div className="pho-legend">
      <ul aria-label={text.legend.label}>
        {keys
          .filter(([, shown]) => shown)
          .map(([key]) => (
            <li key={key}>
              <i className={`is-${key}`} aria-hidden="true" />
              {t.legend[key]}
            </li>
          ))}
      </ul>
      <span>{note ?? interpolate(plural(taken, t.taken), { total: desks.length })}</span>
    </div>
  )
}

type RoomRowState = { detail: string; now: boolean; mine: boolean; order: number }

export function roomRow(room: Room, rooms: Rooms, present: boolean): RoomRowState {
  const status = rooms.states.get(room.id)
  const facts = roomFacts(room).join(', ')
  const mine = runningBooking(rooms, room.id)
  if (mine) {
    const time = localClock(new Date(mine.endsAt), timeZoneOf(rooms))
    return { detail: interpolate(t.yours, { time }), now: false, mine: true, order: 0 }
  }
  if (!status) return { detail: facts, now: false, mine: false, order: 0 }
  if (status.state.kind === 'busy') {
    const detail = [status.label, status.holder?.person.name].filter(Boolean).join(', ')
    return { detail, now: false, mine: false, order: 2 }
  }
  const now = present && quickChoices(status.state, rooms.now).length > 0
  return {
    detail: [status.label, facts].join(', '),
    now,
    mine: false,
    order: status.state.kind === 'free' ? 0 : 1,
  }
}

export function FloorRooms({
  floor,
  rooms,
  present,
  onOpen,
}: {
  floor: MapFloor
  rooms: Rooms
  present: boolean
  onOpen: (room: Room) => void
}) {
  const rows = floor.rooms
    .map((room) => ({ room, ...roomRow(room, rooms, present) }))
    .sort((left, right) => left.order - right.order)
  return (
    <section className="phn-group" aria-labelledby="pho-rooms">
      <h2 className="phn-group-title" id="pho-rooms">
        {text.roomsHere}
        {rows.length > 0 ? <span className="phn-group-count">{rows.length}</span> : null}
      </h2>
      {rows.length === 0 ? <p className="pho-none">{text.noRooms}</p> : null}
      <ul className="phn-rows">
        {rows.map(({ room, detail, now, mine }) => (
          <li key={room.id}>
            <button type="button" className="phn-row pho-press" onClick={() => onOpen(room)}>
              <span className="phn-row-text">
                <span className="phn-row-title">{room.name}</span>
                <span className="phn-row-detail">
                  <span className="phn-cut">{detail}</span>
                </span>
              </span>
              {mine ? (
                <span className="pho-with-you">
                  <StatusDot status="info" />
                  {t.withYou}
                </span>
              ) : null}
              {now ? (
                <span className="pho-use">{t.use}</span>
              ) : (
                <CaretRight className="phn-row-go" weight="bold" aria-hidden="true" />
              )}
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}

export function FreeDesks({ floor, onOpen }: { floor: MapFloor; onOpen: (deskId: string) => void }) {
  const { desks } = floorStats(floor)
  if (desks === 0) return null
  const groups = floor.islands
    .map((island) => ({ island, free: island.desks.filter(isFreeDesk) }))
    .filter(({ free }) => free.length > 0)
  const total = groups.reduce((sum, { free }) => sum + free.length, 0)
  const free = text.myDesk.free
  return (
    <section className="phn-group" aria-labelledby="pho-free">
      <h2 className="phn-group-title" id="pho-free">
        {free.heading}
        {total > 0 ? <span className="phn-group-count">{total}</span> : null}
      </h2>
      {total === 0 ? <p className="pho-none">{free.none}</p> : null}
      {groups.map(({ island, free: open }) => {
        const team = island.label || free.noTeam
        return (
          <fieldset key={island.id} className="pho-free">
            <legend>{team}</legend>
            {open.map((desk) => (
              <button
                key={desk.id}
                type="button"
                aria-label={interpolate(free.desk, { label: desk.label, team })}
                onClick={() => onOpen(desk.id)}
              >
                {desk.label}
              </button>
            ))}
          </fieldset>
        )
      })}
    </section>
  )
}

function FloorPicker({
  floors,
  value,
  onChange,
}: {
  floors: readonly MapFloor[]
  value: string
  onChange: (id: string) => void
}) {
  const strip = useStrip<HTMLDivElement>(value)
  if (floors.length < 2) return null
  return (
    <div ref={strip} className="pho-floors">
      <RadioGroup
        label={text.floors}
        hideLabel
        look="plain"
        className="phn-seg"
        options={floorChoices(floors).map(({ id, label, name }) => ({
          value: id,
          label,
          'aria-label': name,
          className: id === value ? 'on' : undefined,
        }))}
        value={value}
        onChange={onChange}
      />
    </div>
  )
}

type Target = { floorId: string; selection: OfficeSelection }

export function targetOf(map: OfficeMap, sheet: OfficeSheet | null, bookings: readonly RoomBooking[]) {
  if (!sheet) return null
  if (sheet.kind === 'desk') {
    const place = findDeskPlace(map, sheet.id)
    return place ? { floorId: place.floor.id, selection: { kind: 'desk' as const, id: sheet.id } } : null
  }
  const roomId =
    sheet.kind === 'room' ? sheet.id : (bookings.find(({ id }) => id === sheet.id)?.roomId ?? null)
  const found = findRoom(map, roomId)
  return found ? { floorId: found.floor.id, selection: { kind: 'room' as const, id: found.room.id } } : null
}

type Question = { booking: RoomBooking; over: string | null }

type SheetView = { title: string; body: ReactNode }

function useKept<T>(value: T | null): T | null {
  const last = useRef(value)
  if (value) last.current = value
  return last.current
}

export function PhoneOfficeScreen({ map, viewer, desk, rooms, memory }: PhoneOffice) {
  const { sheet, open, close } = useOfficeSheet()
  const viewerId = viewer.person.id
  const target: Target | null = targetOf(map, sheet, rooms.mine)
  const [floorId, setFloorId] = useState(
    () =>
      target?.floorId ?? memory.floorId ?? myDeskPlace(map, viewerId)?.floor.id ?? map.floors[0]?.id ?? '',
  )
  const [followed, setFollowed] = useState(target?.selection.id ?? null)
  const [marked, setMarked] = useState<Target | null>(null)
  const [question, setQuestion] = useState<Question | null>(null)
  const [view, setView] = useState<OfficeView>(readOfficeView)
  const plan = useRef<HTMLDivElement>(null)
  const showing = useRef(false)
  const timeZone = timeZoneOf(rooms)
  const floor = map.floors.find(({ id }) => id === floorId) ?? map.floors[0]
  const sheetId = sheet?.id ?? null
  const targetId = target?.selection.id ?? null

  if (targetId !== followed) {
    setFollowed(targetId)
    if (target) {
      setFloorId(target.floorId)
      setMarked(null)
    }
  }

  useEffect(() => {
    memory.floorId = floorId
  }, [memory, floorId])

  useEffect(() => {
    if (!marked || sheetId) return
    plan.current?.scrollIntoView({ block: 'center' })
  }, [marked, sheetId])

  const picking = useMemo<DeskPicking>(
    () => ({
      viewerId,
      onPick: (deskId) => {
        if (deskId) open({ kind: 'desk', id: deskId })
      },
      onPickRoom: (roomId) => {
        if (roomId) open({ kind: 'room', id: roomId })
      },
      rooms: rooms.states,
    }),
    [viewerId, open, rooms.states],
  )

  const asked = question && (question.over === null || question.over === sheetId) ? question : null
  const ask = (booking: RoomBooking) => {
    haptic('tap')
    setQuestion({ booking, over: sheetId })
  }
  const leave = () => {
    setQuestion(null)
    if (sheetId) close()
  }
  const show = (next: Target | null) => {
    showing.current = true
    setMarked(next)
    close()
  }

  const sheetView = (): SheetView | null => {
    if (asked) {
      return {
        title: releaseQuestion(asked.booking, rooms.now).title,
        body: (
          <ReleaseQuestion
            booking={asked.booking}
            rooms={rooms}
            onKeep={() => setQuestion(null)}
            onDone={leave}
          />
        ),
      }
    }
    if (sheet?.kind === 'desk') {
      const place = findDeskPlace(map, sheet.id)
      if (!place) return null
      return {
        title: interpolate(text.deskTitle, { label: place.desk.label }),
        body: (
          <DeskSheet place={place} viewer={viewer} desk={desk} onShow={() => show(target)} onDone={close} />
        ),
      }
    }
    if (sheet?.kind === 'room') {
      const found = findRoom(map, sheet.id)
      if (!found) return null
      return {
        title: roomTitle(found.room.name),
        body: (
          <RoomSheet
            key={found.room.id}
            {...found}
            rooms={rooms}
            viewerId={viewerId}
            present={viewer.present}
            onRelease={ask}
            onDone={close}
          />
        ),
      }
    }
    const booking = rooms.mine.find(({ id }) => id === sheet?.id)
    if (!booking) return null
    return {
      title: roomTitle(booking.roomName),
      body: (
        <BookingSheet
          booking={booking}
          rooms={rooms}
          onShow={() => show(target)}
          onRelease={() => ask(booking)}
        />
      ),
    }
  }

  const current = sheetView()
  const kept = useKept(current)

  if (!floor) {
    return <EmptyState icon={OfficeIcon} title={text.empty.title} text={text.empty.text} />
  }

  const selection = target?.selection ?? (marked?.floorId === floor.id ? marked.selection : null)
  const drawn = (
    <PhonePlan key={floor.id} floor={floor} selection={selection} picking={picking} timeZone={timeZone} />
  )
  const scene = view === 'scene'
  return (
    <div className="pho">
      <div className="pho-top">
        <FloorPicker
          floors={map.floors}
          value={floor.id}
          onChange={(id) => {
            haptic('pick')
            setMarked(null)
            setFloorId(id)
          }}
        />
        <button
          type="button"
          className="pho-scene-switch"
          aria-pressed={scene}
          aria-label={t.sceneLabel}
          onClick={() => {
            haptic('pick')
            const next = scene ? 'plan' : 'scene'
            rememberOfficeView(next)
            setView(next)
          }}
        >
          <span>{t.scene}</span>
        </button>
      </div>
      <div ref={plan} className={scene ? 'pho-plan is-scene' : 'pho-plan'}>
        {scene ? (
          <Suspense fallback={drawn}>
            <Office3D
              floor={floor}
              selection={selection}
              picking={picking}
              onUnavailable={() => setView('plan')}
            />
          </Suspense>
        ) : (
          drawn
        )}
      </div>
      <Legend floor={floor} viewerId={viewerId} note={scene ? t.turn : undefined} />
      {rooms.status === 'failed' ? (
        <div className="phn-partial" role="status">
          <span>{t.partial.text}</span>
          <Button variant="quiet" onClick={rooms.retry}>
            {t.partial.retry}
          </Button>
        </div>
      ) : null}
      {myDeskPlace(map, viewerId) ? null : (
        <section className="phn-group" aria-labelledby="pho-desk">
          <h2 className="phn-group-title" id="pho-desk">
            {text.myDesk.heading}
          </h2>
          <p className="pho-none">
            {text.myDesk.none}. {viewer.present ? text.myDesk.noneHint : text.myDesk.notPresent}
          </p>
        </section>
      )}
      {rooms.status === 'loading' ? <BookingBones /> : null}
      {rooms.status === 'ready' ? (
        <OwnBookings
          rooms={rooms}
          onOpen={({ id }) => {
            haptic('tap')
            open({ kind: 'booking', id })
          }}
          onRelease={ask}
        />
      ) : null}
      <FloorRooms
        floor={floor}
        rooms={rooms}
        present={viewer.present}
        onOpen={({ id }) => {
          haptic('tap')
          open({ kind: 'room', id })
        }}
      />
      <FreeDesks
        floor={floor}
        onOpen={(id) => {
          haptic('tap')
          open({ kind: 'desk', id })
        }}
      />
      <Dialog
        open={current !== null}
        onClose={leave}
        title={kept?.title ?? ''}
        returnTo={() => {
          const toPlan = showing.current
          showing.current = false
          return toPlan
            ? (plan.current?.querySelector<HTMLElement>('.office-plan, .office-3d') ?? null)
            : null
        }}
      >
        {kept?.body}
      </Dialog>
    </div>
  )
}

export function PhoneOfficePage() {
  useEffect(() => {
    document.title = pageTitle(text.title)
  }, [])
  return <WithOffice bones={<OfficeBones />}>{(office) => <PhoneOfficeScreen {...office} />}</WithOffice>
}
