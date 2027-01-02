import { CaretRight } from '@phosphor-icons/react'
import { type ReactNode, useState } from 'react'
import { Link } from 'react-router'
import { localClock } from '../../../../src/admission/time.js'
import type { MapFloor, Room } from '../../../../src/org/office.js'
import type { BookingRefusal, RoomBooking, RoomHolder } from '../../../../src/org/room-booking.js'
import { interpolate, plural } from '../../i18n/format.js'
import { haptic } from '../../phone/app-bridge.js'
import { Avatar } from '../../ui/avatar.js'
import { Button } from '../../ui/button.js'
import { HoldNote, useHold } from '../../ui/hold.js'
import { ArrowSquareOutIcon } from '../../ui/icons.js'
import { type Status, StatusDot } from '../../ui/status-dot.js'
import { messages } from './messages.js'
import { roomBookingPath } from './office-sheet.js'
import { timeZoneOf } from './phone-office-data.js'
import { phoneOfficeMessages } from './phone-office-messages.js'
import {
  canExtend,
  extendedEnd,
  holdersFrom,
  isRunning,
  type QuickChoice,
  sheetChoices,
  whenShort,
} from './room-agenda.js'
import { type Rooms, refusalText } from './use-rooms.js'

const text = messages.office.booking
const t = phoneOfficeMessages
const shownHolders = 4

export const roomFacts = (room: Room): string[] => [
  plural(room.capacity, messages.office.seats),
  ...room.equipment,
]

export const bareRoom = (name: string) => name.replace(/^sala\s+/i, '')

export const roomTitle = (name: string) => interpolate(t.room, { name: bareRoom(name) })

export function runningBooking(rooms: Rooms, roomId: string): RoomBooking | undefined {
  return rooms.mine.find((booking) => booking.roomId === roomId && isRunning(booking, rooms.now))
}

export function OutsideLink({
  href,
  label,
  className,
  children,
}: {
  href: string
  label?: string
  className: string
  children: ReactNode
}) {
  return (
    <a className={className} href={href} target="_blank" rel="noreferrer" aria-label={label}>
      {children}
      {label ? null : <span className="e-visually-hidden">{t.newTab}</span>}
    </a>
  )
}

function QuickUse({
  choices,
  busy,
  timeZone,
  onUse,
}: {
  choices: readonly QuickChoice[]
  busy: boolean
  timeZone: string
  onUse: (choice: QuickChoice) => void
}) {
  const held = useHold() !== null
  if (choices.length === 0) return null
  return (
    <fieldset className="pho-quick">
      <legend className="pho-label">{t.use}</legend>
      {choices.map((choice) => {
        const time = localClock(new Date(choice.slot.endsAt), timeZone)
        const until = interpolate(t.until, { time })
        const [title, detail] =
          choice.minutes === null
            ? [interpolate(text.card.untilNext, { time }), t.untilNext]
            : [text.card.minutes[String(choice.minutes)], until]
        return (
          <button
            key={choice.slot.endsAt}
            type="button"
            className="pho-choice"
            disabled={held}
            aria-disabled={busy}
            onClick={() => {
              if (!busy) onUse(choice)
            }}
          >
            <b>{title}</b>
            <span>{detail}</span>
          </button>
        )
      })}
    </fieldset>
  )
}

function Holders({
  holders,
  viewerId,
  now,
  timeZone,
}: {
  holders: readonly RoomHolder[]
  viewerId: string
  now: Date
  timeZone: string
}) {
  if (holders.length === 0) return null
  return (
    <section aria-labelledby="pho-holders">
      <h3 className="pho-label" id="pho-holders">
        {text.card.holders}
      </h3>
      <ul className="phn-rows with-photos pho-bleed">
        {holders.slice(0, shownHolders).map((holder) => {
          const { person } = holder
          const own = person.id === viewerId
          const row = (
            <>
              <Avatar name={person.name} personId={person.id} />
              <span className="phn-row-text">
                <span className="phn-row-title">{own ? t.you : person.name}</span>
                <span className="phn-row-detail">{whenShort(holder, now, timeZone)}</span>
              </span>
            </>
          )
          return (
            <li key={`${person.id} ${holder.startsAt}`}>
              {own ? (
                <div className="phn-row">{row}</div>
              ) : (
                <Link className="phn-row" to={`/people/${person.id}`}>
                  {row}
                  <CaretRight className="phn-row-go" weight="bold" aria-hidden="true" />
                </Link>
              )}
            </li>
          )
        })}
      </ul>
    </section>
  )
}

export function Refusal({ refusal }: { refusal: BookingRefusal | 'failed' | null }) {
  if (!refusal) return null
  return (
    <p className="pho-problem" role="alert">
      {refusalText(refusal)}
    </p>
  )
}

function InUse({
  booking,
  busy,
  extendable,
  onExtend,
  onRelease,
}: {
  booking: RoomBooking
  busy: boolean
  extendable: boolean
  onExtend: () => void
  onRelease: () => void
}) {
  return (
    <div className="phn-sheet-actions">
      <HoldNote />
      {extendable ? (
        <Button
          variant="primary"
          sends
          aria-disabled={busy}
          onClick={() => {
            if (!busy) onExtend()
          }}
        >
          {text.card.extend}
        </Button>
      ) : null}
      <Button onClick={onRelease}>{text.card.release}</Button>
      {booking.url ? (
        <OutsideLink className="e-btn e-btn-default" href={booking.url}>
          <ArrowSquareOutIcon weight="bold" aria-hidden="true" />
          {t.invite}
        </OutsideLink>
      ) : null}
    </div>
  )
}

function Unavailable({ rooms, present }: { rooms: Rooms; present: boolean }) {
  if (!present) return <p className="phn-sheet-text">{text.refused.not_present}</p>
  if (rooms.status === 'loading') return <p className="phn-sheet-text">{text.card.loading}</p>
  if (rooms.status !== 'failed') return <p className="phn-sheet-text">{text.card.off}</p>
  return (
    <>
      <p className="phn-sheet-text">{text.card.failed}</p>
      <div className="phn-sheet-actions">
        <Button onClick={rooms.retry}>{text.card.retry}</Button>
      </div>
    </>
  )
}

const dots: Record<'mine' | 'free' | 'busy' | 'unknown', Status> = {
  mine: 'info',
  free: 'ok',
  busy: 'warn',
  unknown: 'idle',
}

export function RoomSheet({
  floor,
  room,
  rooms,
  viewerId,
  present,
  onRelease,
  onDone,
}: {
  floor: MapFloor
  room: Room
  rooms: Rooms
  viewerId: string
  present: boolean
  onRelease: (booking: RoomBooking) => void
  onDone: () => void
}) {
  const [refusal, setRefusal] = useState<BookingRefusal | 'failed' | null>(null)
  const timeZone = timeZoneOf(rooms)
  const agenda = rooms.agendas?.rooms.find((candidate) => candidate.roomId === room.id)
  const status = rooms.states.get(room.id)
  const mine = runningBooking(rooms, room.id)
  const act = async (action: () => ReturnType<Rooms['book']>) => {
    setRefusal(null)
    const outcome = await action()
    if (outcome.status === 'booked') {
      onDone()
      return
    }
    haptic('wrong')
    setRefusal(outcome.status)
  }
  const facts = [floor.name, ...roomFacts(room)].join(', ')
  if (!agenda || !status) {
    return (
      <>
        <p className="phn-sheet-text">{facts}</p>
        <Unavailable rooms={rooms} present={present} />
      </>
    )
  }
  return (
    <>
      <p className="phn-sheet-text">{facts}</p>
      <p className="pho-state">
        <StatusDot status={dots[mine ? 'mine' : status.state.kind]} />
        {mine ? interpolate(t.yours, { time: localClock(new Date(mine.endsAt), timeZone) }) : status.label}
      </p>
      {mine ? null : (
        <QuickUse
          choices={sheetChoices(status.state, rooms.now)}
          busy={rooms.busy}
          timeZone={timeZone}
          onUse={({ slot }) =>
            void act(() => rooms.book(room.id, { title: text.form.defaultTitle, ...slot }))
          }
        />
      )}
      {mine ? null : <HoldNote />}
      <Refusal refusal={refusal} />
      {mine ? (
        <InUse
          booking={mine}
          busy={rooms.busy}
          extendable={canExtend(mine, agenda.busy)}
          onExtend={() => void act(() => rooms.change(mine, { endsAt: extendedEnd(mine) }))}
          onRelease={() => onRelease(mine)}
        />
      ) : null}
      <Holders
        holders={holdersFrom(agenda, rooms.now)}
        viewerId={viewerId}
        now={rooms.now}
        timeZone={timeZone}
      />
      <ul className="phn-rows pho-bleed pho-more">
        <li>
          <Link className="phn-row" to={roomBookingPath(room.id)} replace>
            <span className="phn-row-text">
              <span className="phn-row-title">{text.card.bookOther}</span>
            </span>
            <CaretRight className="phn-row-go" weight="bold" aria-hidden="true" />
          </Link>
        </li>
        <li>
          <OutsideLink className="phn-row" href={agenda.calendarUrl}>
            <span className="phn-row-text">
              <span className="phn-row-title">{t.who}</span>
              <span className="phn-row-detail">{t.whoHint}</span>
            </span>
            <ArrowSquareOutIcon className="pho-out" weight="bold" aria-hidden="true" />
          </OutsideLink>
        </li>
      </ul>
    </>
  )
}
