import { CaretDown } from '@phosphor-icons/react'
import { type FormEvent, type ReactNode, useId, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import type { RoomBooking, RoomSlot } from '../../../../src/org/room-booking.js'
import { interpolate } from '../../i18n/format.js'
import { haptic } from '../../phone/app-bridge.js'
import { useGoBack } from '../../phone/go-back.js'
import { PhoneTrouble } from '../../phone/trouble.js'
import { PageHeader } from '../../shell/page-header.js'
import { Bone } from '../../ui/bone.js'
import { Button } from '../../ui/button.js'
import { CalendarPanel } from '../../ui/calendar.js'
import { Dialog } from '../../ui/dialog.js'
import { Select } from '../../ui/select.js'
import { useStrip } from '../../ui/strip.js'
import { messages } from './messages.js'
import { findRoom } from './office-search.js'
import { officeRoute } from './office-sheet.js'
import { capital } from './phone-bookings.js'
import { type PhoneOffice, timeZoneOf, WithOffice } from './phone-office-data.js'
import { phoneOfficeMessages } from './phone-office-messages.js'
import { bareRoom, Refusal } from './phone-room-sheet.js'
import {
  busyText,
  type ColumnBlock,
  clockRange,
  dayColumn,
  endClocks,
  nearBookingDays,
  startClocks,
} from './room-agenda.js'
import { SubjectField } from './room-booking-dialog.js'
import { useBookingForm } from './use-booking-form.js'
import type { Rooms } from './use-rooms.js'

const text = messages.office.booking.form
const t = phoneOfficeMessages

const shortDay = new Intl.DateTimeFormat('pt-BR', { weekday: 'short', timeZone: 'UTC' })

export function dayName(day: string, days: readonly string[]): string {
  if (day === days[0]) return t.form.today
  if (day === days[1]) return t.form.tomorrow
  const weekday = shortDay.format(new Date(`${day}T12:00:00Z`)).replace('.', '')
  const [, month, date] = day.split('-')
  const near = days.includes(day)
  return `${capital(weekday)}, ${near ? Number(date) : `${Number(date)}/${month}`}`
}

function DayPicker({
  value,
  today,
  last,
  error,
  onChange,
}: {
  value: string | null
  today: string
  last: string
  error: string | undefined
  onChange: (day: string) => void
}) {
  const [choosing, setChoosing] = useState(false)
  const strip = useStrip<HTMLDivElement>(value)
  const days = nearBookingDays(today, last)
  const other = value !== null && !days.includes(value)
  const pick = (day: string) => {
    haptic('pick')
    onChange(day)
  }
  return (
    <fieldset className="pho-days">
      <legend className="pho-label">{text.date}</legend>
      <div ref={strip}>
        {days.map((day) => (
          <button
            key={day}
            type="button"
            className={day === value ? 'pho-day on' : 'pho-day'}
            aria-pressed={day === value}
            onClick={() => pick(day)}
          >
            {dayName(day, days)}
          </button>
        ))}
        <button
          type="button"
          className={other ? 'pho-day on' : 'pho-day'}
          aria-haspopup="dialog"
          onClick={() => setChoosing(true)}
        >
          {other ? dayName(value, days) : t.form.otherDay}
          <CaretDown weight="bold" aria-hidden="true" />
        </button>
      </div>
      {error ? (
        <p className="pho-problem" role="alert">
          {error}
        </p>
      ) : null}
      <Dialog open={choosing} onClose={() => setChoosing(false)} title={t.form.pickDay}>
        <div className="phn-month">
          <CalendarPanel
            marks={{ start: value, end: value }}
            initial={value ?? today}
            today={today}
            bounds={{ min: today, max: last }}
            onPick={(day) => {
              pick(day)
              setChoosing(false)
            }}
          />
        </div>
      </Dialog>
    </fieldset>
  )
}

const hourHeight = 40
const labelFrom = 27
const tallFrom = 45

const inPixels = (minutes: number) => (minutes * hourHeight) / 60

export function DayColumnView({
  busy,
  chosen,
  conflict,
  date,
  timeZone,
}: {
  busy: readonly RoomSlot[]
  chosen: RoomSlot | null
  conflict: boolean
  date: string
  timeZone: string
}) {
  const column = dayColumn(busy, chosen, date, timeZone)
  const place = ({ from, minutes }: { from: number; minutes: number }) => ({
    top: inPixels(from),
    height: inPixels(minutes) - 2,
  })
  const look = (kind: string, { minutes }: ColumnBlock) =>
    ['pho-block', kind, minutes < tallFrom ? 'is-short' : ''].filter(Boolean).join(' ')
  const name = (block: ColumnBlock) => {
    if (!chosen || conflict || block.minutes < labelFrom) return null
    if (block.minutes < tallFrom) return t.form.yours
    return interpolate(t.form.yoursAt, { range: clockRange(chosen, timeZone) })
  }
  return (
    <div className="pho-column" style={{ height: inPixels(column.minutes) + 20 }} aria-hidden="true">
      {column.hours.map((hour, index) => (
        <span key={hour} className="pho-hour" style={{ top: index * hourHeight }}>
          {`${hour}:00`}
        </span>
      ))}
      <div>
        {column.busy.map((block) => (
          <span key={block.startsAt} className={look('', block)} style={place(block)}>
            {block.minutes >= labelFrom ? t.form.busy : null}
          </span>
        ))}
        {column.chosen ? (
          <span
            className={look(conflict ? 'is-conflict' : 'is-yours', column.chosen)}
            style={place(column.chosen)}
          >
            {name(column.chosen)}
          </span>
        ) : null}
      </div>
    </div>
  )
}

function DayAgenda({ booked }: { booked: ReturnType<typeof useBookingForm> }) {
  const { busy, reading, form, slot, conflict, timeZone } = booked
  const titleId = useId()
  return (
    <section className="pho-agenda" aria-labelledby={titleId} aria-busy={reading}>
      <h2 className="pho-label" id={titleId}>
        {text.agenda}
      </h2>
      {busy && form.date ? (
        <>
          <p className="e-visually-hidden" role="status">
            {busyText(busy, timeZone)}
          </p>
          <DayColumnView
            busy={busy}
            chosen={slot}
            conflict={conflict !== null}
            date={form.date}
            timeZone={timeZone}
          />
        </>
      ) : reading ? (
        <div role="status">
          <span className="e-visually-hidden">{text.loading}</span>
          <div className="phn-bones" aria-hidden="true">
            <Bone className="pho-bone-column" height={380} />
          </div>
        </div>
      ) : (
        <p className="phn-sheet-text">{text.unread}</p>
      )}
    </section>
  )
}

export function PhoneBookingForm({
  roomId,
  booking,
  rooms,
  onDone,
}: {
  roomId: string
  booking?: RoomBooking
  rooms: Rooms
  onDone: () => void
}) {
  const booked = useBookingForm({ roomId, booking, rooms })
  const { form, conflict, nextClock, timeError, refusal, change } = booked
  const errorId = useId()
  const starts = startClocks({
    date: form.date,
    current: form.from,
    now: rooms.now,
    timeZone: booked.timeZone,
  })
  const options = (clocks: string[]) => clocks.map((clock) => ({ value: clock, label: clock }))
  const time = (chosen: (value: string) => void) => (value: string) => {
    haptic('pick')
    chosen(value)
  }

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (await booked.submit()) onDone()
    else haptic('wrong')
  }

  return (
    <form className="phn-form" noValidate onSubmit={(event) => void submit(event)}>
      <SubjectField value={form.title} error={booked.titleError} onChange={(title) => change({ title })} />
      <DayPicker
        value={form.date}
        today={booked.today}
        last={booked.last}
        error={booked.dateError}
        onChange={(date) => change({ date })}
      />
      <div className={timeError ? 'pho-times is-wrong' : 'pho-times'}>
        <Select
          label={text.from}
          searchable={false}
          options={options(starts)}
          value={form.from}
          aria-describedby={timeError ? errorId : undefined}
          onChange={time(booked.startAt)}
        />
        <Select
          label={text.to}
          searchable={false}
          options={options(endClocks(form.from, form.to))}
          value={form.to}
          aria-describedby={timeError ? errorId : undefined}
          onChange={time(booked.endAt)}
        />
      </div>
      <div role="status">
        {timeError ? (
          <p className="pho-problem" id={errorId}>
            {timeError}
          </p>
        ) : null}
        {nextClock ? (
          <button
            type="button"
            className="pho-next"
            onClick={() => {
              haptic('pick')
              booked.startAt(nextClock)
            }}
          >
            {interpolate(text.useNext, { time: nextClock })}
          </button>
        ) : null}
      </div>
      <DayAgenda booked={booked} />
      <div className="phn-send">
        <Refusal refusal={refusal} />
        <Button type="submit" variant="primary" sends disabled={conflict !== null || rooms.busy}>
          {rooms.busy ? (booking ? text.savingEdit : text.saving) : booking ? text.saveEdit : text.save}
        </Button>
      </div>
    </form>
  )
}

function FormBones() {
  return (
    <div role="status" aria-live="polite" aria-busy="true">
      <span className="e-visually-hidden">{text.loading}</span>
      <div className="phn-bones phn-form" aria-hidden="true">
        <Bone width="72px" height={14} />
        <Bone width="100%" height={48} />
        <Bone width="40px" height={14} />
        <Bone width="100%" height={44} />
        <Bone width="100%" height={48} />
        <Bone width="100%" height={360} />
      </div>
    </div>
  )
}

function Closed({ rooms, present }: { rooms: Rooms; present: boolean }) {
  const refused = messages.office.booking
  return (
    <p className="pho-none is-page">
      {present && rooms.status === 'off' ? refused.card.off : refused.refused.not_present}
    </p>
  )
}

function Missing({ title, text: detail, back }: { title: string; text: string; back: string }) {
  const navigate = useNavigate()
  return (
    <PhoneTrouble
      title={title}
      text={detail}
      retry={back}
      onRetry={() => navigate(officeRoute, { replace: true })}
    />
  )
}

function BookingPage({
  office: { rooms, viewer },
  title,
  children,
}: {
  office: PhoneOffice
  title: string
  children: () => ReactNode
}) {
  const failed = messages.office.booking.card
  const body = () => {
    if (rooms.status === 'loading') return <FormBones />
    if (rooms.status === 'off') return <Closed rooms={rooms} present={viewer.present} />
    if (rooms.status === 'failed') {
      return (
        <PhoneTrouble
          title={failed.failed}
          text={messages.office.error.text}
          retry={failed.retry}
          onRetry={rooms.retry}
        />
      )
    }
    return children()
  }
  return (
    <>
      <PageHeader title={title} />
      {body()}
    </>
  )
}

function NewBooking({ office, roomId }: { office: PhoneOffice; roomId: string }) {
  const goBack = useGoBack(officeRoute)
  const found = findRoom(office.map, roomId)
  const title = found ? interpolate(t.form.title, { room: bareRoom(found.room.name) }) : t.noRoom.title
  return (
    <BookingPage office={office} title={title}>
      {() =>
        found ? (
          <PhoneBookingForm roomId={found.room.id} rooms={office.rooms} onDone={goBack} />
        ) : (
          <Missing {...t.noRoom} />
        )
      }
    </BookingPage>
  )
}

function ChangeBooking({ office, bookingId }: { office: PhoneOffice; bookingId: string }) {
  const goBack = useGoBack(officeRoute)
  const first = useRef<RoomBooking | undefined>(undefined)
  first.current ??= office.rooms.mine.find(({ id }) => id === bookingId)
  const booking = first.current
  return (
    <BookingPage office={office} title={t.form.editTitle}>
      {() =>
        booking ? (
          <>
            <p className="phn-form-lead">
              {[booking.roomName, findRoom(office.map, booking.roomId)?.floor.name]
                .filter(Boolean)
                .join(', ')}
            </p>
            <PhoneBookingForm
              roomId={booking.roomId}
              booking={booking}
              rooms={office.rooms}
              onDone={goBack}
            />
          </>
        ) : (
          <Missing {...t.gone} />
        )
      }
    </BookingPage>
  )
}

export function PhoneNewBookingPage() {
  const { roomId = '' } = useParams()
  return (
    <WithOffice bones={<FormBones />}>
      {(office) => <NewBooking office={office} roomId={roomId} />}
    </WithOffice>
  )
}

export function PhoneChangeBookingPage() {
  const { bookingId = '' } = useParams()
  return (
    <WithOffice bones={<FormBones />}>
      {(office) => <ChangeBooking office={office} bookingId={bookingId} />}
    </WithOffice>
  )
}
