import type { ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import { emptyDeclaration } from '../../../../src/profile/declaration.js'
import type { EducationEntry } from '../../../../src/profile/education.js'
import { exampleProfileData } from '../../../../src/profile/fixtures.js'
import type { PayView } from '../../../../src/profile/pay.js'
import type { Personal } from '../../../../src/profile/personal.js'
import { loadProfile, type Profile } from '../../../../src/profile/profile.js'
import { inMemoryProfileSource } from '../../../../src/profile/source.js'
import { features } from '../../app/features.js'
import { renderSignedIn } from '../../app/test-render.js'
import { PickField } from '../../phone/pick.js'
import { fixtureSession } from '../../session/fixture-session.js'
import type { Session } from '../../session/session.js'
import { SessionProvider } from '../../session/session-context.js'
import { contactRoute, educationOf, educationRoute, ownTabRoute } from './own-data.js'
import { Answers, Contact, Education, hideWhenAway, OwnDataView, PayContent } from './phone-own-data.js'
import { PhoneContactForm, PhoneEducationForm } from './phone-own-data-forms.js'

vi.mock('../../phone/use-phone.js', () => ({ usePhone: () => true }))

const employee: Session = { ...fixtureSession, roles: ['employee'] }
const today = '2026-12-16'
const nothing = async () => {}

const show = (node: ReactNode, session = employee) =>
  renderToStaticMarkup(
    <SessionProvider session={session}>
      <MemoryRouter>{node}</MemoryRouter>
    </SessionProvider>,
  )

const words = (html: string) => html.replace(/<[^>]+>/g, '|').replace(/\|+/g, '|')

async function own(): Promise<Profile> {
  const profile = await loadProfile({
    source: inMemoryProfileSource(exampleProfileData),
    viewer: { personId: employee.person.id, roles: employee.roles },
    personId: employee.person.id,
    today,
  })
  if (!profile) throw new Error('missing example profile')
  return profile
}

const fields: Personal['fields'] = [
  { field: 'phone', value: '11900000101', changedAt: null },
  { field: 'birth_date', value: '1994-04-12', changedAt: null },
  { field: 'address', value: 'Rua das Abelhas, 100, São Paulo', changedAt: '2026-11-02T12:00:00.000Z' },
  { field: 'emergency_contact', value: null, changedAt: null },
]

const degree: EducationEntry = {
  id: 'degree 1',
  level: 'undergraduate',
  course: 'Psicologia',
  institution: 'Universidade do Vale',
  status: 'completed',
  endYear: 2008,
}

const pay: PayView = {
  current: { amount: '9800.00', effectiveDate: '2025-07-01' },
  entries: [
    { id: 'b', amount: '9800.00', effectiveDate: '2025-07-01', reason: 'promotion', change: 24.1 },
    { id: 'a', amount: '7900.00', effectiveDate: null, reason: null, change: null },
  ],
  canRecord: false,
  latestDate: today,
}

describe('my data on the phone', () => {
  it('opens on the summary, with the four parts the person can read', async () => {
    const html = show(
      <OwnDataView profile={await own()} session={employee} today={today} tab="summary" onTab={() => {}} />,
    )
    expect(html.match(/role="tab"/g)).toHaveLength(4)
    expect(words(html)).toContain('|Resumo|Percurso|Pessoais|Salário|')
    expect(words(html)).toContain('|Tempo de casa|')
    expect(html).not.toContain('Ver em Gente e DP')
  })

  it('takes who corrects positions to the side of People Operations', async () => {
    const session: Session = { ...fixtureSession, roles: ['employee', 'people_team'] }
    const html = show(
      <OwnDataView profile={await own()} session={session} today={today} tab="summary" onTab={() => {}} />,
      session,
    )
    expect(html).toContain(`href="/people/${session.person.id}"`)
    expect(html).toContain('Ver em Gente e DP')
  })

  it('drops the parts that the server does not let the person read', async () => {
    const profile = { ...(await own()), readable: [] }
    const html = show(
      <OwnDataView profile={profile} session={employee} today={today} tab="pay" onTab={() => {}} />,
    )
    expect(words(html)).toContain('|Resumo|Percurso|')
    expect(html).not.toContain('Salário')
  })

  it('shows the contact with the date of each change', () => {
    const html = words(show(<Contact fields={fields} />))
    expect(html).toContain('|+55 (11) 90000-0101|')
    expect(html).toContain('|12 de abril de 1994|')
    expect(html).toContain('|Mudou em 2 de novembro de 2026|')
    expect(html).toContain('|Emergência|Não informado|')
  })

  it('edits the education only when the server lets the person do it', () => {
    const mine = show(<Education entries={[degree]} canEdit />)
    expect(mine).toContain(`href="${educationRoute}"`)
    expect(mine).toContain(`href="${educationOf('degree 1')}"`)
    expect(mine).toContain('aria-label="Editar Graduação em Psicologia"')
    expect(mine).toContain('Universidade do Vale, concluída em 2008')
    const read = show(<Education entries={[{ ...degree, institution: null }]} canEdit={false} />)
    expect(read).not.toContain('href=')
    expect(read).toContain('Concluída em 2008')
    expect(show(<Education entries={[]} canEdit={false} />)).toContain('Nenhuma formação registrada.')
  })

  it('keeps the save of the self declaration off until an answer changes', () => {
    const empty = show(<Answers answers={emptyDeclaration} save={nothing} />)
    expect(empty.match(/is-empty/g)).toHaveLength(3)
    expect(empty).toMatch(/<button[^>]*disabled=""[^>]*>Salvar<\/button>/)
    expect(empty).not.toContain('Apagar tudo')
    const answered = show(<Answers answers={{ ...emptyDeclaration, raceColor: 'brown' }} save={nothing} />)
    expect(answered).toContain('Parda')
    expect(answered).toContain('Apagar tudo')
  })
})

describe('the salary on the phone', () => {
  it('opens hidden, without the values in the page', () => {
    const html = show(<PayContent pay={pay} shown={false} onShow={() => {}} />)
    expect(html).not.toMatch(/9\.800|7\.900|24,1/)
    expect(html.match(/Valor escondido/g)).toHaveLength(3)
    expect(html).toContain('Mostrar')
    expect(html).toContain('1 de julho de 2025, promoção')
    expect(html).toContain('Sem data')
  })

  it('shows the values and the change after the tap', () => {
    const html = words(show(<PayContent pay={pay} shown onShow={() => {}} />))
    expect(html).toContain('|R$ 9.800,00|')
    expect(html).toContain('|+24,1%|')
    expect(html).toContain('|Esconder|')
    expect(html).not.toContain('Valor escondido')
  })

  it('says when no salary is there yet', () => {
    const html = show(
      <PayContent pay={{ ...pay, current: null, entries: [] }} shown={false} onShow={() => {}} />,
    )
    expect(html).toContain('Nenhum salário registrado ainda.')
    expect(html).not.toContain('Mostrar')
    expect(html).not.toContain('Histórico de salário')
  })

  it('hides the values again when the person leaves the app', () => {
    const page = Object.assign(new EventTarget(), { visibilityState: 'visible' as DocumentVisibilityState })
    const hide = vi.fn()
    const stop = hideWhenAway(page, hide)
    page.dispatchEvent(new Event('visibilitychange'))
    expect(hide).not.toHaveBeenCalled()
    page.visibilityState = 'hidden'
    page.dispatchEvent(new Event('visibilitychange'))
    expect(hide).toHaveBeenCalledOnce()
    stop()
    page.dispatchEvent(new Event('visibilitychange'))
    expect(hide).toHaveBeenCalledOnce()
  })
})

describe('the forms of my data on the phone', () => {
  it('fills the contact with what is stored', () => {
    const html = show(
      <PhoneContactForm fields={fields} save={nothing} onClose={() => {}} onSaved={() => {}} today={today} />,
    )
    expect(html).toContain('value="+55 (11) 90000-0101"')
    expect(html).toContain('value="12/04/1994"')
    expect(html).toContain('Rua das Abelhas, 100, São Paulo</textarea>')
  })

  it('asks the course only for the levels that have one, and removes only what exists', () => {
    const form = (entry: EducationEntry | null) =>
      show(
        <PhoneEducationForm
          entry={entry}
          save={nothing}
          onSaved={() => {}}
          remove={nothing}
          onRemoved={() => {}}
        />,
      )
    expect(form(null)).toContain('Escolha o nível')
    expect(form(null)).not.toContain('Curso')
    expect(form(null)).not.toContain('Remover formação')
    expect(form(degree)).toContain('value="Psicologia"')
    expect(form(degree)).toContain('Remover formação')
    expect(form({ ...degree, level: 'high_school', course: null })).not.toContain('Curso')
  })

  it('marks a choice that is missing', () => {
    const html = show(
      <PickField
        label="Nível"
        placeholder="Escolha o nível"
        value={null}
        options={[{ value: 'a', label: 'A' }]}
        error="Escolha o nível."
        onChange={() => {}}
      />,
    )
    expect(html).toContain('data-missing="true"')
    const described = /aria-describedby="([^"]+)"/.exec(html)?.[1]
    expect(html).toContain(`id="${described}"`)
  })

  it('opens the forms with the button that closes', () => {
    for (const route of [contactRoute, educationRoute]) {
      const html = renderSignedIn(route, employee, features)
      expect(html).toContain('aria-label="Fechar"')
    }
    expect(ownTabRoute('summary')).toBe('/me/data')
    expect(ownTabRoute('data')).toBe('/me/data?tab=data')
  })
})
