import { useMemo } from 'react'
import { localClock, localDate } from '../../../../src/admission/time.js'
import { isFreeDesk, type OfficeMap } from '../../../../src/org/office.js'
import type { RoomAgendas, RoomBooking } from '../../../../src/org/room-booking.js'
import { useResource } from '../../api/use-resource.js'
import { type AskEntry, readItems, type TodayEntry, type TodayItem } from '../../app/phone-entries.js'
import { interpolate, plural } from '../../i18n/format.js'
import { onJourney } from '../../session/session.js'
import { useSession } from '../../session/session-context.js'
import { DoorIcon } from '../../ui/icons.js'
import { loadOfficeMap } from './load-office-map.js'
import { messages } from './messages.js'
import { myDeskPlace, officeViewer } from './my-desk.js'
import { officeRoute, sheetPath } from './office-sheet.js'
import { isRunning, roomState } from './room-agenda.js'
import { loadMyBookings, loadRoomAgendas } from './rooms-api.js'

const t = messages.today
const timeZone = 'America/Sao_Paulo'

export type OfficeDay = { bookings: RoomBooking[]; map: OfficeMap | null }

export async function loadOfficeDay(signal: AbortSignal): Promise<OfficeDay> {
  const [bookings, map] = await Promise.allSettled([loadMyBookings(signal), loadOfficeMap(signal)])
  if (bookings.status === 'rejected' && map.status === 'rejected') throw map.reason
  return {
    bookings: bookings.status === 'fulfilled' ? bookings.value : [],
    map: map.status === 'fulfilled' ? map.value : null,
  }
}

export function officeItems({ bookings, map }: OfficeDay, personId: string, now = new Date()): TodayItem[] {
  const today = localDate(now, timeZone)
  const rooms: TodayItem[] = bookings
    .filter(
      ({ answer, startsAt, endsAt }) =>
        answer !== 'declined' &&
        localDate(new Date(startsAt), timeZone) === today &&
        Date.parse(endsAt) > now.getTime(),
    )
    .toSorted((left, right) => Date.parse(left.startsAt) - Date.parse(right.startsAt))
    .map((booking) => {
      const time = localClock(new Date(booking.endsAt), timeZone)
      const floor = map?.floors.find(({ rooms: known }) => known.some(({ id }) => id === booking.roomId))
      return {
        id: `booking-${booking.id}`,
        title: booking.roomName,
        detail: floor ? interpolate(t.untilOn, { time, floor: floor.name }) : interpolate(t.until, { time }),
        to: sheetPath({ kind: 'booking', id: booking.id }),
        at: { label: isRunning(booking, now) ? t.now : localClock(new Date(booking.startsAt), timeZone) },
      }
    })
  const place = map ? myDeskPlace(map, personId) : undefined
  if (!place) return rooms
  return [
    ...rooms,
    {
      id: 'desk',
      title: t.desk,
      detail: interpolate(t.deskAt, { label: place.desk.label, floor: place.floor.name }),
      to: sheetPath({ kind: 'desk', id: place.desk.id }),
      at: { label: t.day, quiet: true },
    },
  ]
}

export function deskToChoose({ map }: Pick<OfficeDay, 'map'>, personId: string): TodayItem[] {
  if (!map || myDeskPlace(map, personId)) return []
  const [widest] = map.floors
    .map(({ name, islands }) => ({
      name,
      free: islands.flatMap((island) => island.desks).filter(isFreeDesk).length,
    }))
    .toSorted((left, right) => right.free - left.free)
  if (!widest?.free) return []
  return [
    {
      id: 'desk-to-choose',
      section: 'arrival',
      title: t.choose,
      detail: interpolate(plural(widest.free, t.freeDesks), { floor: widest.name }),
      to: officeRoute,
    },
  ]
}

export const officeToday: TodayEntry = {
  id: 'office',
  section: 'office',
  order: 1,
  useItems: () => {
    const session = useSession()
    const { person } = session
    const arriving = onJourney(session) && officeViewer(session, localDate(new Date(), timeZone)).present
    return readItems(useResource(loadOfficeDay, { live: true }), (day) => [
      ...officeItems(day, person.id),
      ...(arriving ? deskToChoose(day, person.id) : []),
    ])
  },
}

export function freeRooms({ rooms }: Pick<RoomAgendas, 'rooms'>, now = new Date()): number | null {
  const states = rooms.map((agenda) => roomState(agenda, now).kind)
  if (states.every((kind) => kind === 'unknown')) return null
  return states.filter((kind) => kind === 'free').length
}

export const askRoom: AskEntry = {
  id: 'room',
  order: 2,
  icon: DoorIcon,
  label: t.ask,
  useTarget: () => {
    const load = useMemo(() => (signal: AbortSignal) => loadRoomAgendas(signal), [])
    const resource = useResource(load)
    if (resource.status === 'loading') return 'loading'
    const free = resource.status === 'ready' ? freeRooms(resource.data) : null
    return free === null ? { to: officeRoute } : { to: officeRoute, detail: plural(free, t.free) }
  },
}
