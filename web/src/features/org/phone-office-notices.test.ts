import { describe, expect, it, vi } from 'vitest'
import type { RoomBooking } from '../../../../src/org/room-booking.js'
import { deskPhoneNotice, roomsNoticeText } from './phone-office-notices.js'
import type { RoomsDone } from './use-rooms.js'

const zone = 'America/Sao_Paulo'
const now = new Date('2026-12-15T10:00:00-03:00')
const at = (time: string) => new Date(`2026-12-15T${time}:00-03:00`).toISOString()
const booking = (from: string, to: string, patch: Partial<RoomBooking> = {}): RoomBooking => ({
  id: 'abc',
  roomId: 'favo',
  roomName: 'Favo',
  title: 'Reunião',
  startsAt: at(from),
  endsAt: at(to),
  answer: 'accepted',
  url: null,
  ...patch,
})
const said = (done: Partial<RoomsDone> & Pick<RoomsDone, 'act' | 'booking'>) =>
  roomsNoticeText({ tone: 'success', message: 'do computador', done: { before: null, ...done } }, now, zone)

describe('what the phone says after an action on a room', () => {
  it('says until when the room is theirs', () => {
    expect(said({ act: 'booked', booking: booking('10:00', '10:30') })).toBe(
      'Pronto! A sala Favo é sua agora, até 10:30.',
    )
    expect(
      said({ act: 'changed', before: booking('09:45', '10:15'), booking: booking('09:45', '10:30') }),
    ).toBe('A sala Favo é sua até 10:30.')
  })

  it('says the new time, or that only the subject changed', () => {
    const before = booking('14:00', '15:00')
    expect(said({ act: 'changed', before, booking: booking('15:00', '16:00') })).toBe(
      'Reserva mudada para hoje, das 15:00 às 16:00.',
    )
    expect(said({ act: 'changed', before, booking: { ...before, title: 'Planejamento' } })).toBe(
      'Reserva salva.',
    )
  })

  it('tells a cancelled booking from a room that was left early', () => {
    expect(said({ act: 'released', booking: booking('14:00', '15:00') })).toBe('Reserva cancelada.')
    expect(said({ act: 'released', booking: booking('09:30', '10:30') })).toBe('do computador')
  })

  it('keeps the usual words for a booking ahead, for one the room did not confirm and for a refusal', () => {
    expect(said({ act: 'booked', booking: booking('14:00', '15:00') })).toBe('do computador')
    expect(said({ act: 'booked', booking: booking('10:00', '10:30', { answer: 'pending' }) })).toBe(
      'do computador',
    )
    expect(roomsNoticeText({ tone: 'error', message: 'A sala está ocupada.' }, now, zone)).toBe(
      'A sala está ocupada.',
    )
  })
})

describe('what the phone says after a change of desk', () => {
  it('offers to undo what worked and to try again what failed', () => {
    const choose = vi.fn()
    const done = deskPhoneNotice({ tone: 'success', message: 'Pronto!', undo: { deskId: null } }, choose)
    expect(done).toMatchObject({ tone: 'ok', text: 'Pronto!', action: { label: 'Desfazer' } })
    done.action?.run()
    expect(choose).toHaveBeenLastCalledWith(null)
    const failed = deskPhoneNotice({ tone: 'error', message: 'Falhou.', retry: { deskId: '25' } }, choose)
    expect(failed).toMatchObject({ tone: 'risk', action: { label: 'Tentar de novo' } })
    failed.action?.run()
    expect(choose).toHaveBeenLastCalledWith('25')
  })

  it('has no button when there is nothing to do about it', () => {
    expect(deskPhoneNotice({ tone: 'error', message: 'Não deu.' }, () => undefined)).toEqual({
      tone: 'risk',
      text: 'Não deu.',
    })
  })
})
