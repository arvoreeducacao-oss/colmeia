import { readFileSync } from 'node:fs'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { FrameTitleContext } from '../ui/frame-title.js'
import { ModelHead } from '../ui/model-head.js'
import { drawsSolidGlass, keyboardHeight, shownTitle } from './document-frame.js'
import { noticeTime } from './phone-notice.js'
import { frameTitleOf } from './phone-shell.js'
import { screenKeys } from './screen-key.js'
import { closesSheet } from './sheet-drag.js'

describe('the page around the phone frame', () => {
  it('asks the app and the browser for the whole screen in the served page', () => {
    const page = readFileSync(new URL('../../index.html', import.meta.url), 'utf8')
    expect(page).toContain('<meta name="tools-app" content="edge-to-edge" />')
    expect(page).toMatch(/<meta name="viewport" content="[^"]*viewport-fit=cover[^"]*"/)
  })

  it('names the screen after the title of the document', () => {
    expect(shownTitle('Meu time · Colmeia')).toBe('Meu time')
    expect(shownTitle('Colmeia')).toBe('')
  })

  it('tells the keyboard from the bars of the browser and from a zoom', () => {
    expect(keyboardHeight(844, { height: 508, offsetTop: 0, scale: 1 })).toBe(336)
    expect(keyboardHeight(844, { height: 794, offsetTop: 0, scale: 1 })).toBe(0)
    expect(keyboardHeight(844, { height: 422, offsetTop: 0, scale: 2 })).toBe(0)
  })

  it('draws solid glass on Android', () => {
    expect(drawsSolidGlass('Mozilla/5.0 (Linux; Android 15)')).toBe(true)
    expect(drawsSolidGlass('Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X)')).toBe(false)
  })
})

describe('the gestures of the frame', () => {
  it('closes a sheet on a long drag or a quick flick', () => {
    expect(closesSheet(120, 900)).toBe(true)
    expect(closesSheet(40, 60)).toBe(true)
    expect(closesSheet(40, 400)).toBe(false)
    expect(closesSheet(10, 5)).toBe(false)
  })

  it('keeps a notice longer when it can be undone', () => {
    const notice = { text: 'Pronto', tone: 'ok' as const }
    expect(noticeTime(notice)).toBe(4_000)
    expect(noticeTime({ ...notice, action: { label: 'Desfazer', run: () => undefined } })).toBe(6_000)
  })

  it('keeps the scroll of a screen when only its search changes', () => {
    const keyOf = screenKeys()
    expect(keyOf({ pathname: '/me/office', search: '', key: 'a' })).toBe('a')
    expect(keyOf({ pathname: '/me/office', search: '?floor=2', key: 'b' })).toBe('a')
    expect(keyOf({ pathname: '/me/team', search: '', key: 'c' })).toBe('c')
    expect(keyOf({ pathname: '/me/office', search: '', key: 'a' })).toBe('a')
  })

  it('starts an item the search opens at its own top', () => {
    const keyOf = screenKeys(['track'])
    expect(keyOf({ pathname: '/me/tracks', search: '', key: 'a' })).toBe('a')
    expect(keyOf({ pathname: '/me/tracks', search: '?track=security', key: 'b' })).toBe('b')
    expect(keyOf({ pathname: '/me/tracks', search: '?track=security&from=today', key: 'c' })).toBe('b')
    expect(keyOf({ pathname: '/me/tracks', search: '', key: 'a' })).toBe('a')
  })
})

describe('the title a page repeats', () => {
  const head = (known: Parameters<typeof frameTitleOf>) =>
    renderToStaticMarkup(
      <FrameTitleContext.Provider value={frameTitleOf(...known)}>
        <ModelHead title="Meu PDI" summary="Um plano por ano" />
      </FrameTitleContext.Provider>,
    )

  it('shows once, in the frame, when both say the same', () => {
    expect(head([{ kind: 'inner', parent: '/me' }, 'Meu PDI'])).not.toContain('Meu PDI')
    expect(head([{ kind: 'inner', parent: '/me' }, 'Meu PDI'])).toContain('Um plano por ano')
    expect(head([{ kind: 'today' }, ''])).not.toContain('Meu PDI')
  })

  it('stays in the page when the frame says something else, and always on the computer', () => {
    expect(head([{ kind: 'inner', parent: '/me' }, 'Outra tela'])).toContain('Meu PDI</h2>')
    expect(renderToStaticMarkup(<ModelHead title="Meu PDI" />)).toContain('Meu PDI</h2>')
  })
})
