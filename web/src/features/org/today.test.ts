import { describe, expect, it } from 'vitest'
import { exampleOrg, examplePeopleIds } from '../../../../src/org/fixtures.js'
import { buildOfficeMap } from '../../../../src/org/office.js'
import { exampleDeskId, exampleOfficePlan } from '../../../../src/org/office-fixtures.js'
import { layoutPlan } from '../../../../src/org/plan.js'
import type { RoomBooking } from '../../../../src/org/room-booking.js'
import { deskToChoose, freeRooms, officeItems } from './today.js'

const map = buildOfficeMap({ ...layoutPlan(exampleOfficePlan), ...exampleOrg, today: '2026-12-15' })
const at = (time: string, date = '2026-12-15') => new Date(`${date}T${time}:00-03:00`).toISOString()
const now = new Date(at('14:00'))
const room = map.floors.flatMap((floor) => floor.rooms.map(({ id }) => ({ id, floor: floor.name })))[0]
if (!room) throw new Error('the example has a room')

const booking = (id: string, from: string, to: string, patch: Partial<RoomBooking> = {}): RoomBooking => ({
  id,
  roomId: room.id,
  roomName: 'Favo',
  title: 'Planejamento',
  startsAt: at(from),
  endsAt: at(to),
  answer: 'accepted',
  url: null,
  ...patch,
})

describe('the office in Hoje', () => {
  it('lists the rooms still ahead today, in order, and the desk of the person', () => {
    const bookings = [
      booking('later', '15:00', '15:30'),
      booking('running', '13:30', '14:30'),
      booking('over', '09:00', '10:00'),
      booking('refused', '16:00', '16:30', { answer: 'declined' }),
      booking('tomorrow', '15:00', '15:30', {
        startsAt: at('15:00', '2026-12-16'),
        endsAt: at('15:30', '2026-12-16'),
      }),
    ]
    const items = officeItems({ bookings, map }, examplePeopleIds.marta as string, now)
    expect(items.map(({ id, at: when }) => [id, when?.label])).toEqual([
      ['booking-running', 'Agora'],
      ['booking-later', '15:00'],
      ['desk', 'Hoje'],
    ])
    expect(items[1]).toMatchObject({ title: 'Favo', detail: `até 15:30, ${room.floor}` })
    expect(items[2]?.detail).toMatch(/^Mesa .+, .+ andar$/)
    expect(items[1]?.to).toBe('/me/office?booking=later')
    expect(items[2]?.to).toBe(`/me/office?desk=${exampleDeskId(4, 25)}`)
  })

  it('still shows the rooms when the map did not open, and no desk to someone without one', () => {
    const bookings = [booking('later', '15:00', '15:30')]
    expect(officeItems({ bookings, map: null }, 'anyone', now)).toMatchObject([{ detail: 'até 15:30' }])
    expect(officeItems({ bookings: [], map }, 'nobody', now)).toEqual([])
  })

  it('points who has no desk to the floor with the most free ones', () => {
    const [item, ...others] = deskToChoose({ map }, 'nobody')
    expect(others).toEqual([])
    expect(item).toMatchObject({ section: 'arrival', title: 'Escolher a sua mesa', to: '/me/office' })
    expect(item?.detail).toMatch(/^\d+ livres? no .+ andar$/)
    expect(deskToChoose({ map }, examplePeopleIds.marta as string)).toEqual([])
    expect(deskToChoose({ map: null }, 'nobody')).toEqual([])
  })

  it('counts the rooms that are free now, and stays quiet when nobody knows', () => {
    const agenda = (roomId: string, busy: { startsAt: string; endsAt: string }[] | null) => ({
      roomId,
      busy,
      holders: [],
      calendarUrl: 'https://calendar.example.com',
    })
    const taken = [{ startsAt: at('13:30'), endsAt: at('14:30') }]
    expect(freeRooms({ rooms: [agenda('a', []), agenda('b', taken), agenda('c', null)] }, now)).toBe(1)
    expect(freeRooms({ rooms: [agenda('a', null)] }, now)).toBeNull()
  })
})
