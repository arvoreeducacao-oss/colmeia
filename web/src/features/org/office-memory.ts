import type { OfficeMap } from '../../../../src/org/office.js'
import { emptyRooms, type RoomsMemory } from './use-rooms.js'

export const freshMs = 5 * 60_000

export type OfficeMemory = {
  personId: string
  at: number
  map: OfficeMap | null
  rooms: RoomsMemory
  floorId: string | null
}

let kept: OfficeMemory | null = null

export function officeMemory(personId: string, now = Date.now()): OfficeMemory {
  if (kept?.personId !== personId) {
    kept = { personId, at: now, map: null, rooms: emptyRooms(), floorId: null }
  } else if (now - kept.at > freshMs) {
    kept = { ...kept, at: now, map: null, rooms: emptyRooms() }
  }
  return kept
}

export function rememberMap(memory: OfficeMemory, map: OfficeMap, now = Date.now()): void {
  memory.map = map
  memory.at = now
}
