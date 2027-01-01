import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import { features } from '../../app/features.js'
import { renderSignedIn } from '../../app/test-render.js'
import { fixtureSession } from '../../session/fixture-session.js'
import { exampleMemory, type Memory } from './api.js'
import { PhoneMemoryView } from './phone-memory.js'

vi.mock('../../phone/use-phone.js', () => ({ usePhone: () => true }))

const memory = exampleMemory(fixtureSession, fixtureSession.person.id)

const show = (shown: Memory) =>
  renderToStaticMarkup(
    <MemoryRouter>
      <PhoneMemoryView memory={shown} notes={shown.notes} today="2026-12-16" onRemove={() => undefined} />
    </MemoryRouter>,
  )

describe('what is remembered about me on the phone', () => {
  it('groups the notes by kind and says where each one came from', () => {
    const html = show(memory)
    const places = ['Preferências', 'Perfil', 'Momento', 'O que nunca entra'].map((title) =>
      html.indexOf(title),
    )
    expect(places.every((place) => place >= 0)).toBe(true)
    expect(places).toEqual(places.toSorted((left, right) => left - right))
    expect(html).toContain('Gosta de mensagens curtas, sem áudio.')
    expect(html).toContain('Anotado pelo time de Gente · 3 de dez')
  })

  it('lets the person delete the notes and not what comes from the record', () => {
    const html = show(memory)
    expect(html.match(/class="mm-trash"/g)).toHaveLength(memory.notes.length)
    expect(html).toContain('Do seu cadastro')
  })

  it('invites the first note and keeps saying what never enters', () => {
    const html = show({ ...memory, moment: [], notes: [] })
    expect(html).toContain('Nenhuma nota além do cadastro.')
    expect(html).not.toContain('Preferências')
    expect(html).toContain('Salário e remuneração')
  })

  it('opens in the phone frame', () => {
    expect(renderSignedIn('/me/memory', fixtureSession, features)).toContain('phn-bones')
  })
})
