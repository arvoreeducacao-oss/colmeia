import { type ReactNode, useCallback, useEffect, useRef, useState } from 'react'
import type { OfficeMap } from '../../../../src/org/office.js'
import { announceChange, useResource } from '../../api/use-resource.js'
import { haptic } from '../../phone/app-bridge.js'
import { usePhoneNotice } from '../../phone/frame.js'
import { PhoneTrouble } from '../../phone/trouble.js'
import { loadOfficeMap } from './load-office-map.js'
import { messages } from './messages.js'
import type { MyDeskNotice, OfficeViewer } from './my-desk.js'
import { saveMyDesk } from './my-desk-api.js'
import { type OfficeMemory, officeMemory, rememberMap } from './office-memory.js'
import { deskPhoneNotice, roomsNoticeText } from './phone-office-notices.js'
import { type MyDesk, useMyDesk, useOfficeViewer } from './use-my-desk.js'
import { type Rooms, type RoomsApi, type RoomsNotice, roomsApi, useRooms } from './use-rooms.js'

export type PhoneOffice = {
  map: OfficeMap
  viewer: OfficeViewer
  desk: MyDesk
  rooms: Rooms
  memory: OfficeMemory
}

export const defaultTimeZone = 'America/Sao_Paulo'

export const timeZoneOf = (rooms: Rooms) => rooms.agendas?.timeZone ?? defaultTimeZone

async function announcing<T>(saving: Promise<T>): Promise<T> {
  const outcome = await saving
  announceChange()
  return outcome
}

const phoneRoomsApi: RoomsApi = {
  ...roomsApi,
  book: (roomId, request) => announcing(roomsApi.book(roomId, request)),
  change: (bookingId, request) => announcing(roomsApi.change(bookingId, request)),
  release: (bookingId) => announcing(roomsApi.release(bookingId)),
}

const saveDesk = (deskId: string | null) => announcing(saveMyDesk(deskId))

function OpenOffice({
  map: loaded,
  viewer,
  memory,
  children,
}: {
  map: OfficeMap
  viewer: OfficeViewer
  memory: OfficeMemory
  children: (office: PhoneOffice) => ReactNode
}) {
  const notify = usePhoneNotice()
  const choose = useRef<MyDesk['choose']>(() => undefined)
  const zone = useRef(defaultTimeZone)
  const tellDesk = useCallback(
    (notice: MyDeskNotice) => {
      haptic(notice.tone === 'success' ? 'done' : 'wrong')
      notify(deskPhoneNotice(notice, (deskId) => choose.current(deskId)))
    },
    [notify],
  )
  const tellRooms = useCallback(
    (notice: RoomsNotice) => {
      const ok = notice.tone === 'success'
      haptic(ok ? 'done' : 'wrong')
      notify({ tone: ok ? 'ok' : 'risk', text: roomsNoticeText(notice, new Date(), zone.current) })
    },
    [notify],
  )
  const desk = useMyDesk(loaded, viewer, { save: saveDesk, tell: tellDesk })
  const rooms = useRooms(viewer.present, phoneRoomsApi, { memory: memory.rooms, tell: tellRooms })
  const { map, pending } = desk
  choose.current = desk.choose
  zone.current = timeZoneOf(rooms)

  useEffect(() => {
    if (!pending) rememberMap(memory, map)
  }, [memory, map, pending])

  return children({ map, viewer, desk, rooms, memory })
}

export function WithOffice({
  bones,
  children,
}: {
  bones: ReactNode
  children: (office: PhoneOffice) => ReactNode
}) {
  const viewer = useOfficeViewer()
  const [memory] = useState(() => officeMemory(viewer.person.id))
  const resource = useResource(loadOfficeMap, { live: true })
  const map = resource.status === 'ready' ? resource.data : memory.map
  if (map) {
    return (
      <OpenOffice map={map} viewer={viewer} memory={memory}>
        {children}
      </OpenOffice>
    )
  }
  if (resource.status === 'error') {
    return <PhoneTrouble {...messages.office.error} onRetry={() => resource.retry?.()} />
  }
  return bones
}
