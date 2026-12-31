import type { MapDesk, MapFloor, Room, Zone } from '../../../../src/org/office.js'
import { deskHeight, wall } from './floor-plan.js'
import { messages } from './messages.js'

export type Box = { x: number; y: number; width: number; height: number }
export type Point = { x: number; y: number }

export const deskBox = (desk: MapDesk): Box => ({
  x: desk.x,
  y: desk.y,
  width: desk.width,
  height: deskHeight,
})

export const desksOf = (floor: MapFloor): MapDesk[] => floor.islands.flatMap((island) => island.desks)

export function planFrame(floor: MapFloor): Box {
  const boxes = [...floor.rooms, ...floor.zones, ...desksOf(floor).map(deskBox)]
  const left = Math.min(wall, ...boxes.map(({ x }) => x))
  const top = Math.min(wall, ...boxes.map(({ y }) => y))
  const right = Math.max(floor.width - wall, ...boxes.map(({ x, width }) => x + width))
  const bottom = Math.max(floor.height - wall, ...boxes.map(({ y, height }) => y + height))
  return { x: left, y: top, width: right - left, height: bottom - top }
}

const percent = (part: number, whole: number) => `${((part / whole) * 100).toFixed(3)}%`

export type Spot = { left: string; top: string; width: string; height: string }

export function spotOf(box: Box, frame: Box): Spot {
  return {
    left: percent(box.x - frame.x, frame.width),
    top: percent(box.y - frame.y, frame.height),
    width: percent(box.width, frame.width),
    height: percent(box.height, frame.height),
  }
}

export function centerOf(box: Box, frame: Box): Point {
  return {
    x: (box.x + box.width / 2 - frame.x) / frame.width,
    y: (box.y + box.height / 2 - frame.y) / frame.height,
  }
}

const letterWidth = 6.4
const nameLetterWidth = 7.2
const stateWidth = 58

export const textWidth = (text: string, letter = letterWidth) => Math.ceil(text.length * letter)

const labelBand = 40

export type IslandLabel = { id: string; text: string; left: number; top: number; room: number }

const islandBox = (desks: readonly MapDesk[]): Box => {
  const x = Math.min(...desks.map((desk) => desk.x))
  const y = Math.min(...desks.map((desk) => desk.y))
  return {
    x,
    y,
    width: Math.max(...desks.map((desk) => desk.x + desk.width)) - x,
    height: Math.max(...desks.map((desk) => desk.y + deskHeight)) - y,
  }
}

export function islandLabels(floor: MapFloor, frame: Box): IslandLabel[] {
  const islands = floor.islands
    .filter((island) => island.desks.length > 0)
    .map((island) => ({ island, box: islandBox(island.desks) }))
  const solid: Box[] = [
    ...islands.map(({ box }) => ({ ...box, y: box.y - labelBand, height: box.height + labelBand })),
    ...floor.rooms,
    ...floor.zones.filter((zone) => zone.kind !== 'area'),
  ]
  return islands
    .filter(({ island }) => island.label.trim() !== '')
    .map(({ island, box }) => {
      const edges = solid
        .filter((other) => other.x > box.x && other.y < box.y && other.y + other.height > box.y - labelBand)
        .map((other) => other.x)
      const edge = Math.min(frame.x + frame.width, ...edges)
      return { id: island.id, text: island.label, left: box.x, top: box.y, room: edge - box.x }
    })
}

const tallest = 280
const labelGap = 8
const roomPadding = 17

export type PlanScale = { width: number; ratio: number; scale: number }

export function planScale(floor: MapFloor, frame: Box, labels: readonly IslandLabel[]): PlanScale {
  const need = Math.max(
    0,
    ...labels.map(({ text, room }) => (textWidth(text) + labelGap) / room),
    ...floor.rooms.map(
      ({ name, width }) => (Math.max(textWidth(name, nameLetterWidth), stateWidth) + roomPadding) / width,
    ),
  )
  const scale = Math.min(need, tallest / frame.height)
  return { width: Math.round(frame.width * scale), ratio: frame.height / frame.width, scale }
}

const smallestScreen = 288
const letterHeight = 16
const labelLift = 3

export type ZoneLabel = { text: string; upright: boolean }

export function zoneLabel(zone: Zone, frame: Box, scale: number): ZoneLabel | null {
  const name = zone.label || messages.office.zones[zone.kind]
  const text = name.charAt(0).toLocaleUpperCase('pt-BR') + name.slice(1)
  const shown = Math.max(scale, smallestScreen / frame.width)
  const upright = zone.kind === 'entrance' && zone.height > zone.width
  const [along, across] = upright ? [zone.height, zone.width] : [zone.width, zone.height]
  const room = zone.kind === 'reception' ? across * 2 : across
  const fits = textWidth(text) <= along * shown && (upright || letterHeight <= room * shown)
  return fits ? { text, upright } : null
}

export function planPoint(
  at: { x: number; y: number },
  shown: { left: number; top: number; width: number; height: number },
  frame: Box,
): { point: Point; scale: number } {
  const scale = shown.width / frame.width
  return {
    point: { x: frame.x + (at.x - shown.left) / scale, y: frame.y + (at.y - shown.top) / scale },
    scale,
  }
}

const gapTo = (value: number, from: number, to: number) => Math.max(from - value, 0, value - to)

export function deskNear(desks: readonly MapDesk[], { x, y }: Point, reach: number): MapDesk | undefined {
  let best: { desk: MapDesk; gap: number } | undefined
  for (const desk of desks) {
    const gap = Math.hypot(gapTo(x, desk.x, desk.x + desk.width), gapTo(y, desk.y, desk.y + deskHeight))
    if (gap <= reach && (!best || gap < best.gap)) best = { desk, gap }
  }
  return best?.desk
}

export type YouSide = 'right' | 'left' | 'down' | 'up'
export type YouSpot = { left: string; top: string; side: YouSide; shift: number }

const youSize = { width: 44, height: 22, gap: 3, snug: 1 }
const youShifts = [0, -8, 8, -14, 14]
const nameWeight = 4

const overlap = (one: Box, other: Box) =>
  Math.max(0, Math.min(one.x + one.width, other.x + other.width) - Math.max(one.x, other.x)) *
  Math.max(0, Math.min(one.y + one.height, other.y + other.height) - Math.max(one.y, other.y))

export function youSpot(
  desk: MapDesk,
  floor: MapFloor,
  frame: Box,
  scale: number,
  labels: readonly IslandLabel[],
): YouSpot {
  const { x, y, width, height } = deskBox(desk)
  const island = floor.islands.find(({ desks }) => desks.some(({ id }) => id === desk.id))
  const rows = islandBox(island?.desks ?? [desk])
  const across = x + width / 2
  const middle = y + height / 2
  const [wide, tall] = [youSize.width / scale, youSize.height / scale]
  const [gap, snug] = [youSize.gap / scale, youSize.snug / scale]
  const places: { side: YouSide; at: Point; box: Box; shift: number }[] = [
    {
      side: 'right',
      at: { x: x + width, y: middle },
      box: { x: x + width + gap, y: middle - tall / 2, width: wide, height: tall },
      shift: 0,
    },
    {
      side: 'left',
      at: { x, y: middle },
      box: { x: x - gap - wide, y: middle - tall / 2, width: wide, height: tall },
      shift: 0,
    },
    ...youShifts.map((shift) => ({
      side: 'down' as const,
      at: { x: across, y: rows.y + rows.height },
      box: {
        x: across - wide / 2 + shift / scale,
        y: rows.y + rows.height + snug,
        width: wide,
        height: tall,
      },
      shift,
    })),
    ...youShifts.map((shift) => ({
      side: 'up' as const,
      at: { x: across, y },
      box: { x: across - wide / 2 + shift / scale, y: y - snug - tall, width: wide, height: tall },
      shift,
    })),
  ]
  const taken: Box[] = [
    ...desksOf(floor)
      .filter(({ id }) => id !== desk.id)
      .map(deskBox),
    ...floor.zones,
  ]
  const named: Box[] = [
    ...floor.rooms,
    ...labels.map(({ text, left, top }) => ({
      x: left,
      y: top - (letterHeight + labelLift) / scale,
      width: textWidth(text) / scale,
      height: letterHeight / scale,
    })),
  ]
  const over = (box: Box, others: readonly Box[]) =>
    others.reduce((sum, other) => sum + overlap(box, other), 0)
  const cost = (box: Box) =>
    Math.round(wide * tall - overlap(box, frame) + over(box, taken) + nameWeight * over(box, named))
  const [best] = places.toSorted((one, other) => cost(one.box) - cost(other.box))
  const { side, at, shift } = best as (typeof places)[number]
  return {
    left: percent(at.x - frame.x, frame.width),
    top: percent(at.y - frame.y, frame.height),
    side,
    shift,
  }
}

const floorWord = /\s+andar$/i

export function floorChoices(floors: readonly MapFloor[]): { id: string; label: string; name: string }[] {
  const short = floors.length > 2
  return floors.map(({ id, name }) => ({ id, name, label: short ? name.replace(floorWord, '') : name }))
}
