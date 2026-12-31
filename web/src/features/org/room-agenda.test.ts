import { describe, expect, it } from 'vitest'
import type { RoomAgendas, RoomBooking, RoomSlot } from '../../../../src/org/room-booking.js'
import {
  type BookingForm,
  busyText,
  canExtend,
  dayColumn,
  dayStrip,
  endClocks,
  firstConflict,
  formLength,
  formSlot,
  keepMove,
  moveStart,
  nearBookingDays,
  nextFreeStart,
  quickChoices,
  roomState,
  roomStateLabel,
  sheetChoices,
  startClocks,
  suggestedForm,
  timeProblem,
  whenLabel,
  withRecentMoves,
} from './room-agenda.js'

const zone = 'America/Sao_Paulo'
const at = (time: string, date = '2026-12-15') => new Date(`${date}T${time}:00-03:00`)
const slot = (from: string, to: string, date?: string): RoomSlot => ({
  startsAt: at(from, date).toISOString(),
  endsAt: at(to, date).toISOString(),
})
const booking = (own: RoomSlot): RoomBooking => ({
  ...own,
  id: 'abc',
  roomId: 'room',
  roomName: 'Favo',
  title: 'Planejamento',
  answer: 'accepted',
  url: null,
})
const form = (patch: Partial<BookingForm> = {}): BookingForm => ({
  title: 'Reunião',
  date: '2026-12-15',
  from: '14:00',
  to: '15:00',
  ...patch,
})

describe('what a room says now', () => {
  const labelAt = (time: string, busy: RoomSlot[] | null) =>
    roomStateLabel(roomState({ busy }, at(time)), zone)

  it('is free until the next meeting, or for the rest of the day', () => {
    expect(labelAt('10:00', [slot('11:00', '12:00')])).toBe('livre até 11:00')
    expect(labelAt('12:00', [slot('11:00', '12:00')])).toBe('livre o resto do dia')
  })

  it('stays busy through meetings that touch each other', () => {
    const busy = [slot('12:00', '13:00'), slot('11:00', '12:00'), slot('14:00', '15:00')]
    expect(labelAt('11:30', busy)).toBe('ocupada até 13:00')
  })

  it('never calls a room free when its agenda did not answer', () => {
    expect(labelAt('10:00', null)).toBe('agenda sem resposta')
  })
})

describe('using a room now', () => {
  const minutesAt = (time: string, busy: RoomSlot[]) =>
    quickChoices(roomState({ busy }, at(time)), at(time)).map((choice) => choice.minutes)

  it('offers only what fits before the next meeting', () => {
    expect(minutesAt('10:00', [])).toEqual([15, 30, 60])
    expect(minutesAt('10:20', [slot('11:00', '12:00')])).toEqual([15, 30])
    expect(minutesAt('10:50', [slot('11:00', '12:00')])).toEqual([null])
    expect(minutesAt('10:57', [slot('11:00', '12:00')])).toEqual([])
    expect(minutesAt('11:10', [slot('11:00', '12:00')])).toEqual([])
  })

  it('stretches a meeting only while the room is free after it', () => {
    const own = booking(slot('10:00', '11:00'))
    expect(canExtend(own, [slot('10:00', '11:00')])).toBe(true)
    expect(canExtend(own, [slot('10:00', '11:00'), slot('11:10', '12:00')])).toBe(false)
    expect(canExtend(own, null)).toBe(false)
    expect(canExtend(booking(slot('10:00', '14:00')), [])).toBe(false)
  })
})

describe('choosing a time', () => {
  it('starts from the next quarter of an hour the room has free', () => {
    expect(suggestedForm({ busy: [] }, at('10:07'), zone)).toMatchObject({ from: '10:15', to: '10:45' })
    expect(suggestedForm({ busy: [slot('10:00', '12:00')] }, at('10:07'), zone)).toMatchObject({
      date: '2026-12-15',
      from: '12:00',
      to: '12:30',
    })
  })

  it('moves the end together with the start', () => {
    const length = formLength(form())
    expect(moveStart(form(), '16:30', length)).toMatchObject({ from: '16:30', to: '17:30' })
    expect(moveStart(form(), '23:30', length)).toMatchObject({ from: '23:30', to: '15:00' })
  })

  it('keeps the length while the start is being typed', () => {
    const length = formLength(form())
    const typing = moveStart(form(), null, length)
    expect(typing).toMatchObject({ from: null, to: '15:00' })
    expect(moveStart(typing, '16:30', length)).toMatchObject({ from: '16:30', to: '17:30' })
    expect(formLength(form({ to: '13:00' }))).toBeNull()
  })

  it.each([
    [form({ to: null }), 'missing'],
    [form({ to: '13:00' }), 'backwards'],
    [form({ to: '14:03' }), 'tooShort'],
    [form({ to: '18:30' }), 'tooLong'],
    [form({ from: '08:00', to: '09:00' }), 'past'],
    [form({ from: '09:30', to: '11:00' }), 'past'],
    [form(), null],
  ])('checks the time before asking the calendar (%#)', (value, problem) => {
    expect(timeProblem(value, zone, at('10:00'))).toBe(problem)
  })

  it('lets a running meeting keep its start', () => {
    const running = form({ from: '09:30', to: '10:45' })
    expect(timeProblem(running, zone, at('10:00'), slot('09:30', '10:30'))).toBeNull()
  })

  it('finds the meeting in the way and the next time that fits', () => {
    const wanted = formSlot(form(), zone) as RoomSlot
    const busy = [slot('14:30', '15:00'), slot('15:30', '16:00')]
    expect(firstConflict(busy, wanted)).toEqual(slot('14:30', '15:00'))
    expect(nextFreeStart(busy, wanted)).toBe(at('16:00').toISOString())
    expect(firstConflict([slot('15:00', '16:00')], wanted)).toBeNull()
  })
})

describe('what the viewer just did, while the calendar catches up', () => {
  const nina = { id: 'nina', name: 'Nina Duarte' }
  const agendas = (busy: RoomSlot[] | null, held: RoomSlot[] = []): RoomAgendas => ({
    date: '2026-12-15',
    timeZone: zone,
    rooms: [
      {
        roomId: 'room',
        busy,
        holders: held.map((own) => ({ ...own, person: nina })),
        calendarUrl: 'https://calendar.google.com/calendar/embed?src=a',
      },
    ],
  })
  const move = (freed: RoomSlot | null, taken: RoomSlot | null) => ({
    roomId: 'room',
    freed,
    taken,
    until: at('10:01').getTime(),
  })
  const now = at('10:00')

  it('shows a cancelled time as free, and only for a moment', () => {
    const late = agendas([slot('11:00', '12:00'), slot('15:00', '16:00')], [slot('11:00', '12:00')])
    const moves = [move(slot('11:00', '12:00'), null)]
    expect(withRecentMoves(late, moves, now).rooms).toMatchObject([
      { busy: [slot('15:00', '16:00')], holders: [] },
    ])
    expect(withRecentMoves(late, moves, at('10:02'))).toEqual(late)
  })

  it('shows a moved booking at its new time only', () => {
    const moves = [move(slot('11:00', '12:00'), slot('11:30', '12:30'))]
    const moved = [{ busy: [slot('11:30', '12:30')] }]
    expect(withRecentMoves(agendas([slot('11:00', '12:00')]), moves, now).rooms).toMatchObject(moved)
    const caughtUp = agendas([slot('11:30', '12:30')], [slot('11:30', '12:30')])
    expect(withRecentMoves(caughtUp, moves, now)).toEqual(caughtUp)
  })

  it('leaves other days, other rooms and an agenda without an answer alone', () => {
    const other = { ...move(slot('11:00', '12:00'), null), roomId: 'other' }
    const tomorrow = move(null, slot('11:00', '12:00', '2026-12-16'))
    const day = agendas([slot('11:00', '12:00')])
    expect(withRecentMoves(day, [other, tomorrow], now)).toEqual(day)
    const silent = agendas(null)
    expect(withRecentMoves(silent, [move(null, slot('11:00', '12:00'))], now)).toEqual(silent)
  })

  it('keeps who booked when a cancelled time is booked again', () => {
    const cancelled = keepMove([], move(slot('11:00', '12:00'), null), now)
    const again = keepMove(cancelled, move(null, slot('11:00', '12:00')), now)
    const day = agendas([slot('11:00', '12:00')], [slot('11:00', '12:00')])
    expect(withRecentMoves(day, again, now)).toEqual(day)
  })
})

describe('the day in words and in the strip', () => {
  it('says when a booking is', () => {
    const now = at('10:00')
    expect(whenLabel(slot('09:30', '10:30'), now, zone)).toBe('agora, até 10:30')
    expect(whenLabel(slot('14:00', '15:00'), now, zone)).toBe('hoje, das 14:00 às 15:00')
    expect(whenLabel(slot('14:00', '15:00', '2026-12-16'), now, zone)).toBe('amanhã, das 14:00 às 15:00')
    expect(whenLabel(slot('14:00', '15:00', '2026-12-18'), now, zone)).toBe(
      'sexta-feira, 18 de dezembro, das 14:00 às 15:00',
    )
  })

  it('lists the busy times', () => {
    expect(busyText([], zone)).toBe('Livre o dia todo.')
    expect(busyText([slot('14:00', '15:00'), slot('09:00', '10:00')], zone)).toBe(
      'Ocupada das 09:00 às 10:00 e das 14:00 às 15:00.',
    )
  })

  it('grows the strip to hold a meeting late in the day', () => {
    const usual = dayStrip([slot('14:00', '15:00')], null, '2026-12-15', zone)
    expect(usual.busy[0]?.left).toBeCloseTo(50)
    const late = dayStrip([], slot('22:00', '23:00'), '2026-12-15', zone)
    expect((late.chosen?.left ?? 0) + (late.chosen?.width ?? 0)).toBeCloseTo(100)
  })
})

describe('booking from a phone', () => {
  const choicesAt = (time: string, busy: RoomSlot[]) =>
    sheetChoices(roomState({ busy }, at(time)), at(time)).map(({ minutes, slot: { endsAt } }) => [
      minutes,
      endsAt,
    ])
  const until = (time: string) => at(time).toISOString()

  it('also offers the room up to the next booking', () => {
    expect(choicesAt('10:00', [slot('11:35', '12:00')])).toEqual([
      [15, until('10:15')],
      [30, until('10:30')],
      [60, until('11:00')],
      [null, until('11:35')],
    ])
  })

  it('does not repeat a choice, nor offer one that is longer than a booking can be', () => {
    expect(choicesAt('10:00', [slot('10:30', '11:00')])).toEqual([
      [15, until('10:15')],
      [30, until('10:30')],
    ])
    expect(choicesAt('10:00', [slot('10:10', '11:00')])).toEqual([[null, until('10:10')]])
    expect(choicesAt('10:00', [slot('15:00', '16:00')])).toHaveLength(3)
    expect(choicesAt('10:00', [])).toHaveLength(3)
    expect(choicesAt('10:00', [slot('09:00', '11:00')])).toEqual([])
  })

  it('draws the day in a column of working hours, and stretches it for an early or a late booking', () => {
    const usual = dayColumn([slot('11:00', '12:30')], slot('14:00', '14:30'), '2026-12-15', zone)
    expect(usual.hours).toEqual([9, 10, 11, 12, 13, 14, 15, 16, 17, 18])
    expect(usual.minutes).toBe(540)
    expect(usual.busy).toEqual([{ startsAt: until('11:00'), from: 120, minutes: 90 }])
    expect(usual.chosen).toEqual({ startsAt: until('14:00'), from: 300, minutes: 30 })
    const long = dayColumn([slot('07:30', '08:00')], slot('19:00', '19:15'), '2026-12-15', zone)
    expect([long.hours[0], long.hours.at(-1)]).toEqual([7, 20])
    expect(dayColumn([slot('10:00', '11:00', '2026-12-14')], null, '2026-12-15', zone).busy).toEqual([])
  })

  it('puts today, tomorrow and the next working days one touch away', () => {
    expect(nearBookingDays('2026-12-15', '2027-01-15')).toEqual([
      '2026-12-15',
      '2026-12-16',
      '2026-12-17',
      '2026-12-18',
    ])
    expect(nearBookingDays('2026-12-17', '2027-01-17')).toEqual([
      '2026-12-17',
      '2026-12-18',
      '2026-12-21',
      '2026-12-22',
    ])
    expect(nearBookingDays('2026-12-15', '2026-12-16')).toEqual(['2026-12-15', '2026-12-16'])
  })

  it('lists only the times that can still be booked', () => {
    const now = at('10:20')
    const starts = startClocks({ date: '2026-12-15', current: '14:00', now, timeZone: zone })
    expect(starts.slice(0, 2)).toEqual(['10:15', '10:30'])
    expect(starts.at(-1)).toBe('23:45')
    expect(startClocks({ date: '2026-12-16', current: null, now, timeZone: zone })[0]).toBe('00:00')
  })

  it('keeps in the list a time that is not on the quarter of an hour', () => {
    const now = at('10:00')
    const starts = startClocks({ date: '2026-12-15', current: '09:20', now, timeZone: zone })
    expect(starts.slice(0, 2)).toEqual(['09:20', '10:00'])
    expect(endClocks('10:00', '10:50').slice(0, 5)).toEqual(['10:15', '10:30', '10:45', '10:50', '11:00'])
  })

  it('ends a booking after it starts, at most four hours later', () => {
    const ends = endClocks('10:05', null)
    expect([ends[0], ends.at(-1)]).toEqual(['10:15', '14:00'])
    expect(endClocks('23:30', null)).toEqual(['23:45'])
    expect(endClocks(null, null)[0]).toBe('00:00')
  })
})
