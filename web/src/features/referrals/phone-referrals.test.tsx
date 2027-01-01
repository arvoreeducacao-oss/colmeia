import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import { features } from '../../app/features.js'
import { renderSignedIn } from '../../app/test-render.js'
import { fixtureSession } from '../../session/fixture-session.js'
import type { MyReferrals } from './api.js'
import { exampleReferrals } from './example.js'
import { PhoneReferralForm, PhoneReferralsView, phoneStateLine } from './phone-referrals.js'

vi.mock('../../phone/use-phone.js', () => ({ usePhone: () => true }))

const data = exampleReferrals()

const show = (shown: MyReferrals) =>
  renderToStaticMarkup(
    <MemoryRouter>
      <PhoneReferralsView data={shown} resend={async () => undefined} />
    </MemoryRouter>,
  )

const form = (openingId: string | null, openings = data.openings) =>
  renderToStaticMarkup(
    <PhoneReferralForm openings={openings} openingId={openingId} onSent={() => undefined} />,
  )

describe('my referrals on the phone', () => {
  it('splits who is still in the process from who is not', () => {
    const html = show(data)
    expect(html).toContain('2 pessoas em andamento')
    expect(html.indexOf('Diego Martins')).toBeLessThan(html.indexOf('Encerradas'))
    expect(html.indexOf('Luiza Prado')).toBeGreaterThan(html.indexOf('Encerradas'))
    expect(html).toContain('aria-label="Etapa 4 de 6"')
  })

  it('writes where each person is with the day in words', () => {
    expect(data.referrals.map(phoneStateLine)).toEqual([
      'Na etapa dinâmica com Gente desde 18 de dez',
      'Ainda não se candidatou, link mandado em 16 de dez',
      'Contratação em 4 de nov',
      'Parou na etapa prova de IA em 20 de nov',
    ])
  })

  it('offers to send the link again only to who has not applied', () => {
    expect(show(data).match(/Reenviar o link/g)).toHaveLength(1)
  })

  it('takes each opening to the form with it already chosen', () => {
    expect(show(data)).toContain('href="/me/referrals/new?opening=o-eng"')
    expect(form('o-eng')).toContain('Engenheira de Software Pleno')
    expect(form(null)).toContain('Escolha a vaga')
    expect(form(null, data.openings.slice(0, 1))).toContain('Analista de Customer Success')
  })

  it('explains itself before the first referral', () => {
    const html = show({ referrals: [], openings: [] })
    expect(html).toContain('Você ainda não indicou ninguém')
    expect(html).toContain('Nenhuma vaga aberta agora.')
  })

  it('opens the list and the form in the phone frame', () => {
    expect(renderSignedIn('/me/referrals', fixtureSession, features)).toContain('phn-bones')
    expect(renderSignedIn('/me/referrals/new', fixtureSession, features)).toContain('Indicar alguém')
  })
})
