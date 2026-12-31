import { useCallback, useMemo, useState } from 'react'
import { localClock, localDate } from '../../../../src/admission/time.js'
import {
  type BookingRefusal,
  type BookRoomRequest,
  type RoomBooking,
  type RoomSlot,
  withoutSlot,
} from '../../../../src/org/room-booking.js'
import { useResource } from '../../api/use-resource.js'
import { interpolate } from '../../i18n/format.js'
import { messages } from './messages.js'
import {
  type BookingForm,
  clockRange,
  firstConflict,
  formLength,
  formOf,
  formSlot,
  lastBookableDate,
  mergeSlots,
  moveStart,
  nextFreeStart,
  suggestedForm,
  timeProblem,
} from './room-agenda.js'
import type { Rooms } from './use-rooms.js'

const text = messages.office.booking.form

export type BookingFormState = {
  form: BookingForm
  timeZone: string
  today: string
  last: string
  slot: RoomSlot | null
  busy: RoomSlot[] | null
  reading: boolean
  conflict: RoomSlot | null
  nextClock: string | null
  titleError: string | undefined
  dateError: string | undefined
  timeError: string | null
  refusal: BookingRefusal | 'failed' | null
  change: (patch: Partial<BookingForm>) => void
  startAt: (from: string | null) => void
  endAt: (to: string | null) => void
  submit: () => Promise<boolean>
}

export function useBookingForm({
  roomId,
  booking,
  rooms,
}: {
  roomId: string
  booking?: RoomBooking
  rooms: Rooms
}): BookingFormState {
  const timeZone = rooms.agendas?.timeZone ?? 'America/Sao_Paulo'
  const known = rooms.agendas?.rooms.find((agenda) => agenda.roomId === roomId)
  const [form, setForm] = useState<BookingForm>(() =>
    booking ? formOf(booking, timeZone) : suggestedForm(known, rooms.now, timeZone),
  )
  const [length, setLength] = useState(() => formLength(form))
  const [tried, setTried] = useState(false)
  const [refusal, setRefusal] = useState<BookingRefusal | 'failed' | null>(null)
  const { loadDay } = rooms
  const { date } = form
  const today = localDate(rooms.now, timeZone)
  const last = lastBookableDate(rooms.now, timeZone)
  const inReach = date !== null && date >= today && date <= last
  const load = useCallback(
    async (signal: AbortSignal) => {
      void refusal
      if (!date || !inReach) return null
      const day = await loadDay(signal, date)
      return { date, busy: day.rooms.find((agenda) => agenda.roomId === roomId)?.busy ?? null }
    },
    [loadDay, date, inReach, roomId, refusal],
  )
  const day = useResource(load)
  const own = useMemo(
    () => (booking ? { startsAt: booking.startsAt, endsAt: booking.endsAt } : undefined),
    [booking],
  )
  const reading = day.status === 'loading' || (day.status === 'ready' && day.data?.date !== date)
  const loaded = day.status === 'ready' && day.data?.date === date ? day.data : null
  const busy = loaded?.busy ? (own ? withoutSlot(loaded.busy, own) : mergeSlots(loaded.busy)) : null
  const slot = formSlot(form, timeZone)
  const problem = timeProblem(form, timeZone, rooms.now, own)
  const conflict = slot && busy && !problem ? firstConflict(busy, slot) : null
  const next = slot && busy && conflict ? nextFreeStart(busy, slot) : null
  const nextClock =
    next && localDate(new Date(next), timeZone) === date ? localClock(new Date(next), timeZone) : null
  const timeError = conflict
    ? interpolate(text.conflict, { range: clockRange(conflict, timeZone) })
    : tried && problem
      ? text.problems[problem]
      : null
  const change = (patch: Partial<BookingForm>) => {
    setRefusal(null)
    setForm((current) => ({ ...current, ...patch }))
  }

  const submit = async () => {
    setTried(true)
    const title = form.title.trim()
    if (!title || !slot || problem || conflict || rooms.busy) return false
    const request: BookRoomRequest = { title, ...slot }
    const outcome = booking ? await rooms.change(booking, request) : await rooms.book(roomId, request)
    if (outcome.status === 'booked') return true
    setRefusal(outcome.status)
    return false
  }

  return {
    form,
    timeZone,
    today,
    last,
    slot,
    busy,
    reading,
    conflict,
    nextClock,
    titleError: tried && !form.title.trim() ? text.subjectMissing : undefined,
    dateError: tried && !date ? text.dateMissing : undefined,
    timeError,
    refusal,
    change,
    startAt: (from) => change(moveStart(form, from, length)),
    endAt: (to) => {
      setLength(formLength({ from: form.from, to }) ?? length)
      change({ to })
    },
    submit,
  }
}
