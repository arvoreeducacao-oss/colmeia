import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { type Icon, IconContext } from '@phosphor-icons/react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { drawings, filledDrawings } from './icon-drawings.js'
import * as icons from './icons.js'

const source = join(import.meta.dirname, '..')
const pathsIn = (markup: string) => [...markup.matchAll(/\sd="([^"]+)"/g)].map(([, d]) => d)
const shapes: Record<string, readonly { d: string }[]> = drawings
const components: Record<string, Icon> = icons

describe('icons', () => {
  it('has one component for each drawing', () => {
    const painted = Object.entries(components).map(([name, Drawn]) => [
      name,
      pathsIn(renderToStaticMarkup(<Drawn />)),
    ])
    const expected = Object.entries(shapes).map(([name, paths]) => [`${name}Icon`, paths.map(({ d }) => d)])
    expect(Object.fromEntries(painted)).toEqual(Object.fromEntries(expected))
  })

  it('fills the drawing when the weight asks for it, on the icon or around it', () => {
    const { HeartIcon } = icons
    const filled = filledDrawings.Heart.map(({ d }) => d)
    expect(renderToStaticMarkup(<HeartIcon weight="fill" />)).toContain('fill="currentColor"')
    expect(pathsIn(renderToStaticMarkup(<HeartIcon weight="fill" />))).toEqual(filled)
    expect(
      renderToStaticMarkup(
        <IconContext.Provider value={{ weight: 'fill' }}>
          <HeartIcon />
        </IconContext.Provider>,
      ),
    ).toBe(renderToStaticMarkup(<HeartIcon weight="fill" />))
  })

  it('cuts the detail of each filled icon with its own mask', () => {
    const { CheckCircleIcon } = icons
    const markup = renderToStaticMarkup(
      <>
        <CheckCircleIcon weight="fill" />
        <CheckCircleIcon weight="fill" />
      </>,
    )
    const masks = [...markup.matchAll(/<mask id="([^"]+)"/g)].map(([, id]) => id)
    expect(new Set(masks).size).toBe(2)
    for (const id of masks) expect(markup).toContain(`mask="url(#${id})"`)
  })

  it('never takes from Phosphor an icon that has a drawing here', () => {
    const files = readdirSync(source, { recursive: true, encoding: 'utf8' }).filter(
      (file) => /\.tsx?$/.test(file) && !file.includes('.test.'),
    )
    const taken = files.flatMap((file) =>
      [...readFileSync(join(source, file), 'utf8').matchAll(/\{([^}]*)\} from '@phosphor-icons\/react'/g)]
        .flatMap(([, list = '']) => list.split(',').map((item) => item.trim().split(' as ')[0] ?? ''))
        .filter((name) => name.replace(/Icon$/, '') in drawings)
        .map((name) => `${file}: ${name}`),
    )
    expect(taken).toEqual([])
  })
})
