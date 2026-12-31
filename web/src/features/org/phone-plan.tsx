import { type CSSProperties, type MouseEvent, useMemo } from 'react'
import { localClock } from '../../../../src/admission/time.js'
import type { MapDesk, MapFloor, Room, Zone } from '../../../../src/org/office.js'
import { initials, interpolate } from '../../i18n/format.js'
import { haptic } from '../../phone/app-bridge.js'
import { type DeskPicking, planSummary, roomPickName } from './floor-plan.js'
import { messages } from './messages.js'
import { deskStatus } from './my-desk.js'
import type { OfficeSelection } from './office-search.js'
import { phoneOfficeMessages } from './phone-office-messages.js'
import {
  type Box,
  centerOf,
  deskBox,
  deskNear,
  desksOf,
  type IslandLabel,
  islandLabels,
  planFrame,
  planPoint,
  planScale,
  spotOf,
  type YouSpot,
  youSpot,
  zoneLabel,
} from './phone-plan-layout.js'
import { PlanViewport } from './plan-viewport.js'
import type { RoomState } from './room-agenda.js'

const t = phoneOfficeMessages
const fingerReach = 22

export function shortState(state: RoomState, timeZone: string): string {
  if (state.kind === 'busy')
    return interpolate(t.state.busy, { time: localClock(new Date(state.until), timeZone) })
  return state.kind === 'free' ? t.state.free : t.state.unknown
}

function ZoneLines({ zone }: { zone: Zone }) {
  const { kind, x, y, width, height } = zone
  if (kind === 'kitchen') return null
  if (kind === 'reception') {
    const across = x + width / 2
    return <path className="fp-counter" d={`M${x} ${y + 22}Q${across} ${y} ${x + width} ${y + 22}`} />
  }
  if (kind === 'elevators' || kind === 'booths') {
    const each = (width - 12) / 2
    return (
      <>
        <rect x={x} y={y} width={each} height={height} rx={6} />
        <rect x={x + each + 12} y={y} width={each} height={height} rx={6} />
      </>
    )
  }
  if (kind === 'stairs') {
    const steps = Math.max(2, Math.round(height / 24))
    return (
      <>
        <rect x={x} y={y} width={width} height={height} rx={6} />
        {Array.from({ length: steps - 1 }, (_, index) => y + ((index + 1) * height) / steps).map((at) => (
          <line key={at} x1={x} x2={x + width} y1={at} y2={at} />
        ))}
      </>
    )
  }
  return (
    <rect
      className={kind === 'area' ? 'fp-area' : undefined}
      x={x}
      y={y}
      width={width}
      height={height}
      rx={6}
    />
  )
}

function ZoneName({ zone, frame, scale }: { zone: Zone; frame: Box; scale: number }) {
  const label = zoneLabel(zone, frame, scale)
  const style = spotOf(zone, frame)
  if (zone.kind === 'kitchen') {
    return (
      <span className="fp-kitchen" style={style}>
        {label?.text}
      </span>
    )
  }
  if (!label) return null
  return (
    <span className={`fp-zone is-${zone.kind}${label.upright ? ' is-upright' : ''}`} style={style}>
      <span>{label.text}</span>
    </span>
  )
}

function RoomButton({
  room,
  frame,
  picked,
  picking,
  timeZone,
}: {
  room: Room
  frame: Box
  picked: boolean
  picking: DeskPicking
  timeZone: string
}) {
  const status = picking.rooms?.get(room.id)
  const look = `fp-room${status?.state.kind === 'busy' ? ' is-busy' : ''}${picked ? ' is-picked' : ''}`
  return (
    <button
      type="button"
      className={look}
      style={spotOf(room, frame)}
      aria-label={roomPickName(room, picking.rooms)}
      onClick={() => {
        haptic('tap')
        picking.onPickRoom?.(room.id)
      }}
    >
      <b>{room.name}</b>
      {status ? <span>{shortState(status.state, timeZone)}</span> : null}
    </button>
  )
}

function Desk({
  desk,
  frame,
  picked,
  viewerId,
}: {
  desk: MapDesk
  frame: Box
  picked: boolean
  viewerId?: string
}) {
  const { kind } = deskStatus(desk, viewerId)
  const look = kind === 'arriving' ? 'reserved' : kind
  return (
    <span className={`fp-desk is-${look}${picked ? ' is-picked' : ''}`} style={spotOf(deskBox(desk), frame)}>
      <i>{desk.person ? initials(desk.person.name) : desk.label}</i>
    </span>
  )
}

function IslandName({ label, frame }: { label: IslandLabel; frame: Box }) {
  const { left, top, width } = spotOf({ x: label.left, y: label.top, width: label.room, height: 0 }, frame)
  return (
    <span className="fp-island" style={{ left, top, maxWidth: `calc(${width} - 6px)` }}>
      {label.text}
    </span>
  )
}

function YouTag({ desk, spot, onPick }: { desk: MapDesk; spot: YouSpot; onPick: () => void }) {
  const { left, top, side, shift } = spot
  return (
    <button
      type="button"
      className={`fp-you is-${side}`}
      style={{ '--you-left': `calc(${left} + ${shift}px)`, '--you-top': top } as CSSProperties}
      aria-label={interpolate(t.youLabel, { label: desk.label })}
      onClick={() => {
        haptic('tap')
        onPick()
      }}
    >
      {t.you}
    </button>
  )
}

export function PhonePlan({
  floor,
  selection,
  picking,
  timeZone,
}: {
  floor: MapFloor
  selection: OfficeSelection | null
  picking: DeskPicking
  timeZone: string
}) {
  const { frame, labels, scale } = useMemo(() => {
    const drawn = planFrame(floor)
    const names = islandLabels(floor, drawn)
    return { frame: drawn, labels: names, scale: planScale(floor, drawn, names) }
  }, [floor])
  const desks = desksOf(floor)
  const mine = desks.find((desk) => picking.viewerId && desk.person?.id === picking.viewerId)
  const pickedRoom = floor.rooms.find(({ id }) => selection?.kind === 'room' && id === selection.id)
  const pickedDesk = desks.find(({ id }) => selection?.kind === 'desk' && id === selection.id)
  const target = pickedRoom ?? (pickedDesk && deskBox(pickedDesk)) ?? (mine && deskBox(mine))
  const center = target ? centerOf(target, frame) : null

  const pickNear = (event: MouseEvent<HTMLButtonElement>) => {
    const shown = event.currentTarget.getBoundingClientRect()
    const at = { x: event.clientX, y: event.clientY }
    const { point, scale: size } = planPoint(at, shown, frame)
    const desk = deskNear(desks, point, fingerReach / size)
    if (!desk) return
    haptic('tap')
    picking.onPick(desk.id)
  }

  return (
    <PlanViewport
      label={`${interpolate(messages.office.planTitle, { floor: floor.name })}. ${planSummary(floor)}`}
      pannable
      compact={{ width: scale.width, ratio: scale.ratio, center }}
    >
      <div className="fp">
        <svg
          className="fp-lines"
          viewBox={`${frame.x} ${frame.y} ${frame.width} ${frame.height}`}
          aria-hidden="true"
        >
          {floor.zones.map((zone) => (
            <ZoneLines key={zone.id} zone={zone} />
          ))}
        </svg>
        <div className="fp-names" aria-hidden="true">
          {floor.zones.map((zone) => (
            <ZoneName key={zone.id} zone={zone} frame={frame} scale={scale.scale} />
          ))}
          {desks.map((desk) => (
            <Desk
              key={desk.id}
              desk={desk}
              frame={frame}
              picked={desk.id === pickedDesk?.id}
              viewerId={picking.viewerId}
            />
          ))}
          {labels.map((label) => (
            <IslandName key={label.id} label={label} frame={frame} />
          ))}
        </div>
        <button type="button" className="fp-ground" tabIndex={-1} aria-hidden="true" onClick={pickNear} />
        {floor.rooms.map((room) => (
          <RoomButton
            key={room.id}
            room={room}
            frame={frame}
            picked={room.id === pickedRoom?.id}
            picking={picking}
            timeZone={timeZone}
          />
        ))}
        {mine ? (
          <YouTag
            desk={mine}
            spot={youSpot(mine, floor, frame, scale.scale, labels)}
            onPick={() => picking.onPick(mine.id)}
          />
        ) : null}
      </div>
    </PlanViewport>
  )
}
