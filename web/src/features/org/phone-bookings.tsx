import { DotsThree } from '@phosphor-icons/react'
import { useNavigate } from 'react-router'
import type { RoomBooking } from '../../../../src/org/room-booking.js'
import { interpolate } from '../../i18n/format.js'
import { Button } from '../../ui/button.js'
import { HoldNote } from '../../ui/hold.js'
import {
  ArrowSquareOutIcon,
  CalendarXIcon,
  MapPinIcon,
  PencilSimpleIcon,
  UserPlusIcon,
} from '../../ui/icons.js'
import { StatusDot } from '../../ui/status-dot.js'
import { messages } from './messages.js'
import { changeBookingPath } from './office-sheet.js'
import { timeZoneOf } from './phone-office-data.js'
import { phoneOfficeMessages } from './phone-office-messages.js'
import { OutsideLink } from './phone-room-sheet.js'
import { canExtend, isRunning, whenLabel } from './room-agenda.js'
import type { Rooms } from './use-rooms.js'

const text = messages.office.booking
const t = phoneOfficeMessages

export const capital = (value: string) => value.charAt(0).toLocaleUpperCase('pt-BR') + value.slice(1)

export const isNamed = ({ title }: RoomBooking) =>
  title.trim() !== '' && title.trim() !== text.form.defaultTitle

function Answer({ booking }: { booking: RoomBooking }) {
  if (booking.answer === 'accepted') return null
  const declined = booking.answer === 'declined'
  return (
    <span className="phn-row-detail">
      <StatusDot status={declined ? 'risk' : 'warn'} />
      {declined ? text.mine.declined : text.mine.waiting}
    </span>
  )
}

function RunningRow({
  booking,
  rooms,
  onRelease,
}: {
  booking: RoomBooking
  rooms: Rooms
  onRelease: () => void
}) {
  const agenda = rooms.agendas?.rooms.find(({ roomId }) => roomId === booking.roomId)
  const when = whenLabel(booking, rooms.now, timeZoneOf(rooms))
  return (
    <>
      <div className="phn-row">
        <span className="phn-row-text">
          <span className="phn-row-title">{booking.roomName}</span>
          <span className="phn-row-detail">{capital(when)}</span>
          <Answer booking={booking} />
        </span>
        {canExtend(booking, agenda?.busy ?? null) ? (
          <Button
            variant="tertiary"
            aria-disabled={rooms.busy}
            onClick={() => {
              if (!rooms.busy) rooms.extend(booking)
            }}
          >
            {text.card.extend}
          </Button>
        ) : null}
      </div>
      <div className="pho-pair">
        <Button onClick={onRelease}>{text.card.release}</Button>
        {booking.url ? (
          <OutsideLink
            className="e-btn e-btn-default"
            href={booking.url}
            label={interpolate(text.mine.inviteLabel, { room: booking.roomName, when })}
          >
            <ArrowSquareOutIcon weight="bold" aria-hidden="true" />
            {t.invite}
          </OutsideLink>
        ) : null}
      </div>
    </>
  )
}

function NextRow({ booking, rooms, onOpen }: { booking: RoomBooking; rooms: Rooms; onOpen: () => void }) {
  const when = whenLabel(booking, rooms.now, timeZoneOf(rooms))
  return (
    <button
      type="button"
      className="phn-row pho-press"
      aria-label={interpolate(t.open, { room: booking.roomName, when })}
      onClick={onOpen}
    >
      <span className="phn-row-text">
        <span className="phn-row-title">{booking.roomName}</span>
        <span className="phn-row-detail">{capital(when)}</span>
        <Answer booking={booking} />
      </span>
      <DotsThree className="pho-dots" weight="bold" aria-hidden="true" />
    </button>
  )
}

export function OwnBookings({
  rooms,
  onOpen,
  onRelease,
}: {
  rooms: Rooms
  onOpen: (booking: RoomBooking) => void
  onRelease: (booking: RoomBooking) => void
}) {
  const { mine } = rooms
  return (
    <section className="phn-group" aria-labelledby="pho-mine">
      <h2 className="phn-group-title" id="pho-mine">
        {mine.length > 1 ? t.mine.other : t.mine.one}
        {mine.length > 1 ? <span className="phn-group-count">{mine.length}</span> : null}
      </h2>
      {mine.length === 0 ? <p className="pho-none">{text.mine.none}</p> : null}
      <ul className="phn-rows">
        {mine.map((booking) => (
          <li key={booking.id}>
            {isRunning(booking, rooms.now) ? (
              <RunningRow booking={booking} rooms={rooms} onRelease={() => onRelease(booking)} />
            ) : (
              <NextRow booking={booking} rooms={rooms} onOpen={() => onOpen(booking)} />
            )}
          </li>
        ))}
      </ul>
    </section>
  )
}

export function BookingSheet({
  booking,
  rooms,
  onShow,
  onRelease,
}: {
  booking: RoomBooking
  rooms: Rooms
  onShow: () => void
  onRelease: () => void
}) {
  const navigate = useNavigate()
  const when = whenLabel(booking, rooms.now, timeZoneOf(rooms))
  const running = isRunning(booking, rooms.now)
  return (
    <>
      {isNamed(booking) ? <p className="pho-subject">{booking.title}</p> : null}
      <p className="phn-sheet-text">{capital(when)}</p>
      {booking.answer === 'accepted' ? null : (
        <p className="pho-state">
          <StatusDot status={booking.answer === 'declined' ? 'risk' : 'warn'} />
          {booking.answer === 'declined' ? text.mine.declined : text.mine.waiting}
        </p>
      )}
      <ul className="pho-menu">
        <li>
          <button
            type="button"
            className="phn-menu-row"
            onClick={() => navigate(changeBookingPath(booking.id), { replace: true })}
          >
            <PencilSimpleIcon weight="bold" aria-hidden="true" />
            <span className="phn-cut">{t.change}</span>
          </button>
        </li>
        {booking.url ? (
          <li>
            <OutsideLink className="phn-menu-row" href={booking.url}>
              <UserPlusIcon weight="bold" aria-hidden="true" />
              <span className="phn-cut">{t.invite}</span>
              <ArrowSquareOutIcon className="pho-out" weight="bold" aria-hidden="true" />
            </OutsideLink>
          </li>
        ) : null}
        <li>
          <button type="button" className="phn-menu-row" onClick={onShow}>
            <MapPinIcon weight="bold" aria-hidden="true" />
            <span className="phn-cut">{t.show}</span>
          </button>
        </li>
        <li>
          <button type="button" className="phn-menu-row is-risk" onClick={onRelease}>
            <CalendarXIcon weight="bold" aria-hidden="true" />
            <span className="phn-cut">{running ? text.card.release : t.cancel}</span>
          </button>
        </li>
      </ul>
    </>
  )
}

export function releaseQuestion(booking: RoomBooking, now: Date) {
  return isRunning(booking, now) ? text.mine.confirmRelease : text.mine.confirmCancel
}

export function ReleaseQuestion({
  booking,
  rooms,
  onKeep,
  onDone,
}: {
  booking: RoomBooking
  rooms: Rooms
  onKeep: () => void
  onDone: () => void
}) {
  const running = isRunning(booking, rooms.now)
  const question = releaseQuestion(booking, rooms.now)
  return (
    <>
      <p className="phn-sheet-text">{question.text}</p>
      <div className="phn-sheet-actions">
        <HoldNote />
        <Button
          sends
          variant={running ? 'primary' : 'default'}
          className={running ? undefined : 'pho-risk'}
          aria-disabled={rooms.busy}
          aria-busy={rooms.busy}
          onClick={() => {
            if (!rooms.busy) void rooms.release(booking).then(onDone)
          }}
        >
          {question.confirm}
        </Button>
        <Button onClick={onKeep}>{question.keep}</Button>
      </div>
    </>
  )
}
