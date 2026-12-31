import { describe, expect, it } from 'vitest'
import { exampleOrg } from '../../../../src/org/fixtures.js'
import { buildOfficeMap } from '../../../../src/org/office.js'
import { exampleAssignments, exampleFloors } from '../../../../src/org/office-fixtures.js'
import { freshMs, officeMemory, rememberMap } from './office-memory.js'
import { changeBookingPath, roomBookingPath, sheetOf, sheetPath } from './office-sheet.js'

const map = buildOfficeMap({
  floors: exampleFloors,
  assignments: exampleAssignments,
  people: exampleOrg.people,
  teams: exampleOrg.teams,
  today: '2026-12-15',
})

describe('the address of a sheet', () => {
  const read = (path: string) => sheetOf(new URL(path, 'https://example.com').searchParams)

  it('is the same one that a link opens', () => {
    for (const sheet of [
      { kind: 'room', id: 'favo' },
      { kind: 'desk', id: '25' },
      { kind: 'booking', id: 'a b/c&d' },
    ] as const) {
      expect(read(sheetPath(sheet))).toEqual(sheet)
    }
    expect(read('/me/office')).toBeNull()
    expect(read('/me/office?room=')).toBeNull()
  })

  it('keeps an id with other characters inside its part of the path', () => {
    expect(roomBookingPath('a/b')).toBe('/me/office/rooms/a%2Fb/new')
    expect(changeBookingPath('a?b')).toBe('/me/office/bookings/a%3Fb/edit')
  })
})

describe('what the office remembers between its screens', () => {
  it('opens on what was already loaded, for five minutes', () => {
    const memory = officeMemory('marta', 1_000)
    expect(memory.map).toBeNull()
    rememberMap(memory, map, 2_000)
    memory.floorId = 'fourth'
    expect(officeMemory('marta', 2_000 + freshMs)).toMatchObject({ map, floorId: 'fourth' })
    const later = officeMemory('marta', 2_001 + freshMs)
    expect(later.map).toBeNull()
    expect(later.rooms).toEqual({ data: null, moves: [] })
    expect(later.floorId).toBe('fourth')
  })

  it('never shows to a person what another one loaded', () => {
    const memory = officeMemory('marta', 1_000)
    rememberMap(memory, map, 1_000)
    memory.floorId = 'fourth'
    expect(officeMemory('jorge', 1_001)).toMatchObject({ personId: 'jorge', map: null, floorId: null })
  })
})
