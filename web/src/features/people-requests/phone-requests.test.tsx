import type { ComponentProps } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import { features } from '../../app/features.js'
import { renderSignedIn } from '../../app/test-render.js'
import { fixtureSession } from '../../session/fixture-session.js'
import { exampleOwnLinks } from '../quick-links/example.js'
import { examplePeopleRequests } from './example.js'
import { PhoneRequestsView, requestLine } from './phone-requests.js'

vi.mock('../../phone/use-phone.js', () => ({ usePhone: () => true }))

const data = examplePeopleRequests()

const show = (props: Partial<ComponentProps<typeof PhoneRequestsView>> = {}) =>
  renderToStaticMarkup(
    <MemoryRouter>
      <PhoneRequestsView data={data} {...props} />
    </MemoryRouter>,
  )

describe('requests and benefits on the phone', () => {
  it('puts what waits for the person first, and every request opens outside', () => {
    const html = show({ links: exampleOwnLinks() })
    const order = ['Esperam a sua resposta', 'Com o time de Gente', 'Os seus benefícios', 'O que pedir aqui']
    const places = order.map((title) => html.indexOf(title))
    expect(places).toEqual(places.toSorted((left, right) => left - right))
    expect(places).not.toContain(-1)
    for (const { url } of data.requests) expect(html).toContain(`href="${url}" target="_blank"`)
    expect(html).toContain('para quem é CLT')
  })

  it('tells the code, the day and the step of a request in one line', () => {
    expect(data.requests.map(requestLine)).toEqual([
      'GEN-12, de 18 de dez',
      'GEN-14, de 21 de dez, em análise',
      'GEN-9, de 15 de dez, em andamento',
    ])
  })

  it('keeps the way out small, at the end, and only for who can use it', () => {
    expect(show()).not.toContain('Pedir para sair da empresa')
    expect(show({ door: { open: true, asked: false } })).toContain('href="/me/exit/new"')
    expect(show({ door: { open: true, asked: true } })).toContain('href="/me/exit"')
  })

  it('still offers a new request when there is none open', () => {
    const html = show({ data: { ...data, requests: [] } })
    expect(html).toContain('Nenhum pedido em aberto')
    expect(html).toContain('href="https://requests.example.com/b/gente/new"')
  })

  it('says where to go while the board is off', () => {
    const html = show({ data: { board: null, requests: [] } })
    expect(html).toContain('Os pedidos ainda não estão ligados')
    expect(html).not.toContain('Fazer um pedido')
  })

  it('opens inside the phone frame', () => {
    const html = renderSignedIn('/me/requests', fixtureSession, features)
    expect(html).toContain('phn-bones')
    expect(html).toContain('Carregando os seus pedidos')
  })
})
