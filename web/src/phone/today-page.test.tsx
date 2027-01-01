import { Tray } from '@phosphor-icons/react'
import type { ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { describe, expect, it } from 'vitest'
import type { AskEntry, TodayItem } from '../app/phone-entries.js'
import { AskRowView } from './ask-sheet.js'
import { opensInFrame, PhoneOpening } from './opening.js'
import { arrangeToday, type SectionRead } from './today.js'
import { TodayView } from './today-page.js'

const inRouter = (node: ReactNode) => renderToStaticMarkup(<MemoryRouter>{node}</MemoryRouter>)
const show = (reads: SectionRead[], leads = false) =>
  inRouter(<TodayView today={arrangeToday(reads, '2026-12-16')} leads={leads} />)

const review: TodayItem = {
  id: 'review',
  title: 'Autoavaliação',
  detail: 'Avaliação do 2º semestre, até 18 de dez',
  to: '/me/reviews',
  due: '2026-12-18',
  lead: {
    topic: 'Falta a sua autoavaliação',
    tone: 'warn',
    title: 'Avaliação do 2º semestre',
    text: 'O prazo é 18 de dez.',
    action: 'Fazer a autoavaliação',
  },
}

describe('Hoje', () => {
  it('leads with one card and one main action, and lists the rest with a count', () => {
    const html = show([
      {
        section: 'own',
        read: {
          status: 'ready',
          items: [
            review,
            { id: 'track', title: 'Link e login falso', detail: '', to: '/me/tracks', action: 'Continuar' },
          ],
        },
      },
      {
        section: 'office',
        read: {
          status: 'ready',
          items: [
            { id: 'room', title: 'Sala', detail: 'até 15:30', to: '/me/office', at: { label: '15:00' } },
          ],
        },
      },
    ])
    expect(html).toContain('<b>2 coisas esperam você</b>, 1 vence nesta semana.')
    expect(html.match(/e-btn-primary/g)).toHaveLength(1)
    expect(html).toContain('Fazer a autoavaliação</a>')
    expect(html).toContain('Esperam você<span class="phn-group-count">1</span>')
    expect(html).toContain('No escritório</h2>')
    expect(html).toContain('15:00')
  })

  it('warns about a decision and names the person beside the photo', () => {
    const html = show(
      [
        {
          section: 'decide',
          read: {
            status: 'ready',
            items: [
              { ...review, id: 'first', due: '2026-12-15' },
              {
                id: 'second',
                title: 'Férias de Caetano Ribas',
                detail: '28/dez a 3/jan, time abaixo do mínimo',
                to: '/me/team/time-off',
                due: '2026-12-28',
                warn: true,
                person: { id: 'caetano', name: 'Caetano Ribas' },
              },
            ],
          },
        },
      ],
      true,
    )
    expect(html).toContain('Mais urgente, Falta a sua autoavaliação')
    expect(html).toContain('Pode esperar')
    expect(html).toContain('with-photos')
    expect(html).toContain('time abaixo do mínimo')
  })

  it('has the arrival of who is new, with a meeting that opens nothing and a long list cut short', () => {
    const contents = [1, 2, 3, 4, 5].map(
      (n): TodayItem => ({
        id: `content-${n}`,
        section: 'to_see',
        icon: <Tray />,
        title: `Conteúdo ${n}`,
        detail: 'Vídeo',
        to: `/me/tracks/${n}`,
      }),
    )
    const html = show([
      {
        section: 'arrival',
        read: {
          status: 'ready',
          greeting: { text: 'Oi, Nina. Este é o seu ', strong: 'terceiro dia' },
          items: [
            { id: 'journey', title: 'Minha jornada', detail: '1 de 5 conteúdos vistos', to: '/me/journey' },
            ...contents,
            {
              id: 'meeting',
              section: 'agenda',
              title: 'Café com o time',
              detail: '',
              at: { label: '16:00' },
            },
          ],
        },
      },
    ])
    expect(html).toContain('Oi, Nina. Este é o seu <b>terceiro dia</b>.')
    expect(html).toContain('Para ver hoje<span class="phn-group-count">5</span>')
    expect(html).toContain('Conteúdo 3')
    expect(html).not.toContain('Conteúdo 4')
    expect(html).toMatch(/<button[^>]*aria-expanded="false"[^>]*>Ver os 5<\/button>/)
    expect(html).toMatch(/<div class="phn-row"><span class="phn-row-at">16:00<\/span>/)
    expect(html.indexOf('A sua agenda')).toBeLessThan(html.indexOf('A sua entrada'))
  })

  it('has the shape of the day while it loads and one way out when it fails', () => {
    const loading = show([{ section: 'own', read: { status: 'loading' } }])
    expect(loading).toContain('aria-busy="true"><span class="e-visually-hidden">Abrindo Hoje</span>')
    expect(loading).toContain('phn-bones')
    const failed = show([{ section: 'own', read: { status: 'error' } }])
    expect(failed).toContain('Não conseguimos abrir o seu dia')
    expect(failed).toContain('Tentar de novo</button>')
  })

  it('says a part did not open without hiding the rest', () => {
    const html = show([
      { section: 'own', read: { status: 'ready', items: [review] } },
      { section: 'decide', read: { status: 'error' } },
    ])
    expect(html).toContain('Uma parte do seu dia não abriu.')
    expect(html).toContain('Fazer a autoavaliação')
  })
})

describe('Pedir', () => {
  const entry: AskEntry = {
    id: 'request',
    order: 1,
    icon: Tray,
    label: 'Fazer um pedido',
    useTarget: () => null,
  }
  const row = (target: Parameters<typeof AskRowView>[0]['target']) =>
    inRouter(<AskRowView entry={entry} target={target} onGo={() => undefined} />)

  it('opens a page of ours in place and says when a form opens elsewhere', () => {
    expect(row({ to: '/me/office', detail: '3 livres agora' })).toMatch(/href="\/me\/office".*3 livres agora/)
    const outside = row({ href: 'https://requests.example.com/new' })
    expect(outside).toContain('target="_blank" rel="noreferrer"')
    expect(outside).toContain('(abre em outra aba)')
  })

  it('names the action while its detail loads', () => {
    const html = row('loading')
    expect(html).toContain('Fazer um pedido')
    expect(html).toContain('aria-busy="true"')
  })
})

describe('the first paint', () => {
  it('has the frame of the phone only where the phone frame opens', () => {
    expect(['/', '/me', '/me/time-off'].every(opensInFrame)).toBe(true)
    expect(['/decide', '/mercury', '/careers'].some(opensInFrame)).toBe(false)
  })

  it('already says Hoje at the start and has a plain shape elsewhere', () => {
    expect(renderToStaticMarkup(<PhoneOpening pathname="/" />)).toContain('<h1>Hoje</h1>')
    const elsewhere = renderToStaticMarkup(<PhoneOpening pathname="/me/time-off" />)
    expect(elsewhere).not.toContain('Hoje')
    expect(elsewhere).toContain('role="status">Abrindo a Colmeia</p>')
  })
})
