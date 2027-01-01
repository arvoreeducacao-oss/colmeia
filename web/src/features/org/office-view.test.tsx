import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { exampleOrg } from '../../../../src/org/fixtures.js'
import { buildOfficeMap } from '../../../../src/org/office.js'
import { exampleAssignments, exampleFloors } from '../../../../src/org/office-fixtures.js'
import { clearOf, labelBox, overlaps } from './office-3d.js'
import { OfficeContent } from './office-page.js'
import { readOfficeView, rememberOfficeView } from './office-view.js'

const map = buildOfficeMap({
  floors: exampleFloors,
  assignments: exampleAssignments,
  people: exampleOrg.people,
  teams: exampleOrg.teams,
  today: '2026-12-15',
})

function storage(initial: Record<string, string> = {}) {
  const values = new Map(Object.entries(initial))
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => void values.set(key, value),
  }
}

afterEach(() => vi.unstubAllGlobals())

const page = () =>
  renderToStaticMarkup(
    <MemoryRouter>
      <OfficeContent map={map} />
    </MemoryRouter>,
  )

describe('how to see the floor', () => {
  it('starts on the plan and remembers the choice', () => {
    vi.stubGlobal('localStorage', storage())
    expect(readOfficeView()).toBe('plan')
    rememberOfficeView('scene')
    expect(readOfficeView()).toBe('scene')
    rememberOfficeView('plan')
    expect(readOfficeView()).toBe('plan')
  })

  it('falls back to the plan when the browser keeps nothing', () => {
    vi.stubGlobal('localStorage', {
      getItem: () => {
        throw new Error('blocked')
      },
      setItem: () => {
        throw new Error('blocked')
      },
    })
    expect(readOfficeView()).toBe('plan')
    expect(() => rememberOfficeView('scene')).not.toThrow()
  })

  it('offers the plan and the 3D view beside the floors', () => {
    vi.stubGlobal('localStorage', storage())
    const html = page()
    expect(html).toContain('aria-label="Como ver o andar"')
    expect(html).toContain('<svg class="plan"')
    expect(html).not.toContain('Arraste para girar')
  })

  it('opens in 3D for who chose it, with the plan until it loads and the lists at hand', () => {
    vi.stubGlobal('localStorage', storage({ 'colmeia.office.view': 'scene' }))
    const html = page()
    expect(html).toContain('<svg class="plan"')
    expect(html).toContain('Montando o andar em 3D…')
    expect(html).toContain('Arraste para girar')
    expect(html).toContain('Salas deste andar')
  })
})

describe('labels over the floor', () => {
  const size = { width: 60, height: 20 }

  it('meets only when both sides cross', () => {
    const label = labelBox({ x: 100, y: 100 }, size)
    expect(label).toEqual({ left: 70, right: 130, top: 80, bottom: 100 })
    expect(overlaps(label, labelBox({ x: 150, y: 110 }, size))).toBe(true)
    expect(overlaps(label, labelBox({ x: 160, y: 100 }, size))).toBe(false)
    expect(overlaps(label, labelBox({ x: 100, y: 125 }, size))).toBe(false)
  })

  const face = labelBox({ x: 100, y: 100 }, { width: 22, height: 22 })

  it('slides the name of a team to the side of a face', () => {
    expect(clearOf({ x: 100, y: 100 }, size, [])).toEqual({ x: 100, y: 100 })
    expect(clearOf({ x: 100, y: 100 }, size, [face])).toEqual({ x: 58, y: 100 })
    expect(clearOf({ x: 100, y: 100 }, size, [face], { frame: 180 })).toEqual({ x: 58, y: 100 })
    const edge = labelBox({ x: 40, y: 100 }, { width: 22, height: 22 })
    expect(clearOf({ x: 40, y: 100 }, size, [edge], { frame: 400 })).toEqual({ x: 82, y: 100 })
  })

  it('moves the name above or below the face when the sides are too far', () => {
    expect(clearOf({ x: 100, y: 100 }, size, [face], { frame: 400, reach: 20 })).toEqual({ x: 100, y: 120 })
  })

  it('clears a face between two names on a narrow screen', () => {
    const mine = labelBox({ x: 264.8, y: 101.3 }, { width: 26, height: 26 })
    const names = [
      labelBox({ x: 236.8, y: 69.5 }, { width: 119.3, height: 16 }),
      labelBox({ x: 247.7, y: 123 }, { width: 31.2, height: 16 }),
    ]
    const label = { width: 66.3, height: 16 }
    const moved = clearOf({ x: 281.2, y: 117.9 }, label, [mine], { frame: 358, reach: 10, names })
    expect([mine, ...names].some((other) => overlaps(labelBox(moved, label), other))).toBe(false)
  })

  it('clears that face for a name of any width', () => {
    const mine = labelBox({ x: 264.8, y: 101.3 }, { width: 26, height: 26 })
    const names = [
      labelBox({ x: 236.8, y: 69.5 }, { width: 119.3, height: 16 }),
      labelBox({ x: 247.7, y: 123 }, { width: 31.2, height: 16 }),
    ]
    const widths = Array.from({ length: 40 }, (_, index) => 65 + index / 16)
    const hidden = widths.filter((width) => {
      const label = { width, height: 16 }
      const moved = clearOf({ x: 281.2, y: 117.9 }, label, [mine], { frame: 358, reach: 10, names })
      return [mine, ...names].some((other) => overlaps(labelBox(moved, label), other))
    })
    expect(hidden).toEqual([])
  })

  it('never moves onto a name already placed, which would hide it', () => {
    const spot = { x: 100, y: 100 }
    const below = labelBox({ x: 100, y: 122 }, size)
    const moved = clearOf(spot, size, [face], { frame: 400, reach: 20, names: [below] })
    expect(moved.y).toBe(80)
    expect(overlaps(labelBox(moved, size), below)).toBe(false)
    const left = labelBox({ x: 40, y: 100 }, size)
    expect(clearOf(spot, size, [face], { names: [left] })).toEqual({ x: 142, y: 100 })
    const all = labelBox({ x: 100, y: 400 }, { width: 900, height: 900 })
    expect(clearOf(spot, size, [face], { names: [all] })).toEqual(spot)
  })

  it('goes past its reach only to leave a face, never to dodge another name', () => {
    const spot = { x: 100, y: 100 }
    const left = labelBox({ x: 69, y: 400 }, { width: 18, height: 800 })
    expect(clearOf(spot, size, [], { frame: 400, reach: 20, names: [left] })).toEqual(spot)
    const moved = clearOf(spot, size, [face], { frame: 400, reach: 20, names: [left] })
    expect(moved.x).toBeCloseTo(121)
    expect([face, left].some((other) => overlaps(labelBox(moved, size), other))).toBe(false)
  })

  it('leaves the name where the faces cover it the least when nothing is free', () => {
    const crowd = labelBox({ x: 100, y: 130 }, { width: 400, height: 60 })
    expect(clearOf({ x: 100, y: 100 }, size, [crowd])).toEqual({ x: 100, y: 80 })
    const everywhere = labelBox({ x: 100, y: 400 }, { width: 900, height: 900 })
    expect(clearOf({ x: 100, y: 100 }, size, [everywhere])).toEqual({ x: 100, y: 100 })
  })

  it('takes no room before it is measured', () => {
    expect(labelBox({ x: 5, y: 5 }, undefined)).toEqual({ left: 5, right: 5, top: 5, bottom: 5 })
  })
})
