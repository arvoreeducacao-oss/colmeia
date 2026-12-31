import { describe, expect, it } from 'vitest'
import { exampleOrg } from '../../../../src/org/fixtures.js'
import {
  buildOfficeMap,
  type MapDesk,
  type MapFloor,
  type Room,
  type Zone,
} from '../../../../src/org/office.js'
import { exampleAssignments, exampleFloors } from '../../../../src/org/office-fixtures.js'
import {
  deskNear,
  desksOf,
  floorChoices,
  islandLabels,
  planFrame,
  planPoint,
  planScale,
  spotOf,
  textWidth,
  youSpot,
  zoneLabel,
} from './phone-plan-layout.js'

const map = buildOfficeMap({
  floors: exampleFloors,
  assignments: exampleAssignments,
  people: exampleOrg.people,
  teams: exampleOrg.teams,
  today: '2026-12-15',
})
const floor = map.floors[1] as MapFloor

const desk = (id: string, x: number, y: number, width = 46): MapDesk => ({
  id,
  label: id,
  note: null,
  x,
  y,
  width,
  chair: 'down',
  person: null,
  arriving: false,
})
const block = (id: string, x: number, y: number, columns: number) =>
  Array.from({ length: columns * 2 }, (_, index) =>
    desk(`${id}${index + 1}`, x + (index % columns) * 50, y + Math.floor(index / columns) * 36),
  )
const room = (id: string, x: number, y: number, width: number, height: number): Room => ({
  id,
  name: id,
  capacity: 4,
  equipment: [],
  x,
  y,
  width,
  height,
})
const zone = (kind: Zone['kind'], width: number, height: number, label: string | null = null): Zone => ({
  id: kind,
  kind,
  label,
  x: 100,
  y: 100,
  width,
  height,
})
const plan = (patch: Partial<MapFloor>): MapFloor => ({
  id: 'floor',
  name: 'Floor',
  width: 1440,
  height: 600,
  rooms: [],
  zones: [],
  islands: [],
  ...patch,
})
const deskOf = (label: string) => desksOf(floor).find((item) => item.label === label) as MapDesk
const layout = (drawn: MapFloor) => {
  const frame = planFrame(drawn)
  const labels = islandLabels(drawn, frame)
  return { frame, labels, scale: planScale(drawn, frame, labels) }
}

describe('what the phone draws of a floor', () => {
  it('starts and ends at the walls, and grows for what sits outside them', () => {
    expect(planFrame(floor)).toEqual({ x: 20, y: 20, width: 1000, height: 740 })
    expect(planFrame(plan({ rooms: [room('out', 0, 40, 100, 100)] }))).toMatchObject({ x: 0, width: 1420 })
  })

  it('places everything in shares of the floor, so the drawing grows and shrinks with the finger', () => {
    const frame = planFrame(floor)
    expect(spotOf({ x: 20, y: 20, width: 500, height: 74 }, frame)).toEqual({
      left: '0.000%',
      top: '0.000%',
      width: '50.000%',
      height: '10.000%',
    })
  })
})

describe('the names on the plan', () => {
  it('gives each team the room up to what stands beside it', () => {
    const labels = islandLabels(floor, planFrame(floor))
    expect(labels.map(({ text, room: free }) => [text, free])).toEqual([
      ['Novos Negócios', 300],
      ['Dados', 230],
      ['Design', 200],
      ['Gente e DP', 760],
      ['Atendimento', 300],
      ['Engenharia', 400],
    ])
  })

  it('leaves out a block of desks without a team', () => {
    const islands = [{ id: 'a', label: ' ', desks: block('a', 60, 300, 2) }]
    expect(islandLabels(plan({ islands }), planFrame(plan({ islands })))).toEqual([])
  })

  it('draws the floor wide enough for the longest name, up to a height that fits a phone', () => {
    const narrow = plan({
      islands: [
        { id: 'a', label: 'Novos Negócios', desks: block('a', 60, 300, 2) },
        { id: 'b', label: 'Dados', desks: block('b', 180, 300, 2) },
      ],
    })
    const { frame, scale } = layout(narrow)
    expect(scale.width).toBeGreaterThan(frame.width * 0.45)
    expect(scale.width * scale.ratio).toBeLessThanOrEqual(281)
    expect(layout(floor).scale).toMatchObject({ width: 378, ratio: 0.74 })
  })

  it('names a zone only where the name fits, with a capital letter', () => {
    const frame = planFrame(floor)
    expect(zoneLabel(zone('kitchen', 260, 220), frame, 0.38)).toEqual({ text: 'Copa', upright: false })
    expect(zoneLabel(zone('reception', 140, 48), frame, 0.38)?.text).toBe('Recepção')
    expect(zoneLabel(zone('elevators', 60, 64), frame, 0.38)).toBeNull()
    expect(zoneLabel(zone('area', 300, 80, 'biblioteca'), frame, 0.38)?.text).toBe('Biblioteca')
  })

  it('turns the name of a tall and narrow entrance', () => {
    expect(zoneLabel(zone('entrance', 24, 260), planFrame(floor), 0.38)?.upright).toBe(true)
  })

  it('drops the word every floor repeats when there are more than two', () => {
    const floors = ['Térreo', '3º andar', '4º andar'].map((name) => plan({ id: name, name }))
    expect(floorChoices(floors).map(({ label }) => label)).toEqual(['Térreo', '3º', '4º'])
    expect(floorChoices(floors).map(({ name }) => name)).toEqual(['Térreo', '3º andar', '4º andar'])
    expect(floorChoices(map.floors).map(({ label }) => label)).toEqual(['3º andar', '4º andar'])
  })
})

describe('where "Você" goes', () => {
  const sideOf = (label: string) => {
    const { frame, labels, scale } = layout(floor)
    return youSpot(deskOf(label), floor, frame, scale.scale, labels).side
  }

  it('stays off the other desks and off the names', () => {
    expect(sideOf('25')).toBe('down')
    expect(sideOf('27')).toBe('down')
    expect(sideOf('30')).toBe('right')
  })

  it('slides along the desks before it covers the name of the team below', () => {
    const { frame, labels, scale } = layout(floor)
    const spotFor = (label: string) => youSpot(deskOf(label), floor, frame, scale.scale, labels)
    expect(spotFor('3')).toMatchObject({ side: 'down', shift: 8 })
    expect(spotFor('4')).toMatchObject({ side: 'down', shift: -8 })
    expect(spotFor('25')).toMatchObject({ side: 'down', shift: 0 })
  })

  it('stays inside the floor for a desk against the wall', () => {
    const islands = [{ id: 'a', label: '', desks: [desk('a1', 1370, 540)] }]
    const drawn = plan({ islands })
    const { frame, labels, scale } = layout(drawn)
    expect(youSpot(islands[0]?.desks[0] as MapDesk, drawn, frame, scale.scale || 0.4, labels).side).not.toBe(
      'right',
    )
  })
})

describe('the finger on the plan', () => {
  const desks = desksOf(floor)

  it('turns a point of the screen into a point of the floor', () => {
    const shown = { left: 16, top: 122, width: 500, height: 370 }
    expect(planPoint({ x: 266, y: 307 }, shown, planFrame(floor))).toEqual({
      point: { x: 520, y: 390 },
      scale: 0.5,
    })
  })

  it('takes the desk nearest to the finger, within reach', () => {
    const { x, y, width } = deskOf('25')
    expect(deskNear(desks, { x: x + 2, y: y + 2 }, 58)?.label).toBe('25')
    expect(deskNear(desks, { x: x - 20, y: y - 20 }, 58)?.label).toBe('25')
    expect(deskNear(desks, { x: x + width + 1, y: y + 4 }, 58)?.label).toBe('25')
    expect(deskNear(desks, { x: 700, y: 480 }, 58)).toBeUndefined()
  })
})

it('measures a name by its letters', () => {
  expect(textWidth('Dados')).toBe(32)
})
