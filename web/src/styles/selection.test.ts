import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const root = join(import.meta.dirname, '..')
const css = readFileSync(join(root, 'styles/selection.css'), 'utf8')
const media = '@media (pointer: coarse) {'

type Rule = { selectors: string[]; values: Map<string, string> }

function valuesOf(body: string): Map<string, string> {
  const lines = body.split(';').filter((line) => line.includes(':'))
  return new Map(
    lines.map((line) => {
      const [name = '', value = ''] = line.split(':')
      return [name.trim(), value.trim()]
    }),
  )
}

const rules: Rule[] = [...css.slice(media.length).matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((match) => {
  const [, selector = '', body = ''] = match
  const list = selector.includes(':is(') ? [selector] : selector.split(',')
  return { selectors: list.map((item) => item.trim()), values: valuesOf(body) }
})

const last = (selector: string) => rules.filter(({ selectors }) => selectors.includes(selector)).at(-1)

function screens(folder: string): string[] {
  return readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
    const path = join(folder, entry.name)
    if (entry.isDirectory()) return screens(path)
    const screen = entry.name.endsWith('.tsx') && !entry.name.endsWith('.test.tsx')
    return screen ? [readFileSync(path, 'utf8')] : []
  })
}

describe('text selection on a phone', () => {
  it('changes only touch screens, so a computer keeps the default', () => {
    expect(css.startsWith(media)).toBe(true)
    expect(css.match(/@media/g)).toHaveLength(1)
    expect(css.trimEnd().endsWith('}\n}')).toBe(true)
  })

  it('is loaded by the app', () => {
    expect(readFileSync(join(root, 'main.tsx'), 'utf8')).toContain("import './styles/selection.css'")
  })

  it('selects nothing by default', () => {
    expect(last('body')?.values.get('user-select')).toBe('none')
  })

  it('writes the prefixed property next to the standard one, which an iPhone ignores', () => {
    for (const { selectors, values } of rules) {
      expect(values.get('-webkit-user-select'), selectors.join()).toBe(values.get('user-select'))
    }
  })

  it.each(['input', 'textarea', '[contenteditable="true"]'])('keeps %s selectable', (field) => {
    expect(last(field)?.values.get('user-select')).toBe('text')
    expect(rules.at(-1)?.selectors).toContain(field)
  })

  it.each([
    ['a policy', '.po-policy-section'],
    ['an answer about the policies', '.po-answer-text'],
    ['a written feedback', '.fb-read-text'],
    ['a written review', '.pf-read p'],
    ['a report to the listening channel', '.ls-report-text'],
    ['a fact in a profile', 'dd'],
    ['an e-mail address', 'a[href^="mailto:"]'],
    ['a phone number', 'a[href^="tel:"]'],
    ['a recovery code', 'output'],
    ['content marked by a new screen', '.e-copyable'],
  ])('keeps %s selectable', (_, selector) => {
    expect(last(selector)?.values.get('user-select')).toBe('text')
    expect(last(selector)?.values.get('-webkit-touch-callout')).toBe('default')
  })

  it.each(['a', 'button', 'summary', 'img', 'svg'])('opens no system menu on %s', (selector) => {
    expect(last(selector)?.values.get('-webkit-touch-callout')).toBe('none')
  })

  it('names only classes that a screen still uses', () => {
    const source = screens(root).join('\n')
    const classes = new Set([...css.matchAll(/\.([a-z][\w-]*)/g)].map(([, name = '']) => name))
    const unused = [...classes].filter((name) => !new RegExp(`(?<![\\w-])${name}(?![\\w-])`).test(source))
    expect(unused).toEqual([])
  })
})
