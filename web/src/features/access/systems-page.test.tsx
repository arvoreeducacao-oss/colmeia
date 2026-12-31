import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { describe, expect, it } from 'vitest'
import type { AccessBoard, Reading } from './api.js'
import { leftDate } from './decision.js'
import { boardExample, boardWithLeavers } from './example-data.js'
import { heroPeople, leftoverEntries, leftoverPeopleRows } from './leftovers-view.js'
import { ownerLine, SystemView } from './system-page.js'
import { latestLine, SystemsView } from './systems-page.js'
import {
  filterAccounts,
  filterCounts,
  filterSystems,
  holderCounts,
  kindCounts,
  ownerOptions,
  readingSummary,
  systemAccounts,
  systemRows,
} from './systems-view.js'

const render = (board: AccessBoard = boardExample, entry = '/access/systems') =>
  renderToStaticMarkup(
    <MemoryRouter initialEntries={[entry]}>
      <SystemsView board={board} readState="idle" />
    </MemoryRouter>,
  )

const renderSystem = (systemId: string, board: AccessBoard = boardWithLeavers) =>
  renderToStaticMarkup(
    <MemoryRouter>
      <SystemView
        board={board}
        systemId={systemId}
        backTo="/access/systems?filter=strays"
        readState="idle"
        onRead={() => {}}
        onChanged={() => {}}
      />
    </MemoryRouter>,
  )

const withLinked = (systemId: string, linked: Reading['linked']): AccessBoard => ({
  ...boardWithLeavers,
  people: boardWithLeavers.people.map((row) =>
    linked.some((link) => link.personId === row.id)
      ? { ...row, cells: { ...row.cells, [systemId]: 'has' as const } }
      : row,
  ),
  reading: boardWithLeavers.reading.map((item) =>
    item.id === systemId ? { ...item, state: 'ok' as const, strays: [], linked } : item,
  ),
})

describe('systems view', () => {
  it('counts accounts with and without a person, and puts the systems with a problem last', () => {
    const rows = systemRows(boardExample)
    const google = rows.find((row) => row.id === 'google')
    expect(google).toMatchObject({ accounts: 7, withPerson: 4, withoutPerson: 3, read: true })
    const problems = rows.filter((row) => row.state !== 'ok' || !row.read).map((row) => row.id)
    expect(rows.slice(-problems.length).map((row) => row.id)).toEqual(problems)
    expect(rows.find((row) => row.id === 'github')).toMatchObject({ accounts: 0, withoutPerson: 0 })
  })

  it('filters by name, by accounts without a person and by problem', () => {
    const rows = systemRows(boardExample)
    const counts = filterCounts(rows)
    expect(counts.all).toBe(rows.length)
    expect(filterSystems(rows, 'strays', '').every((row) => row.withoutPerson > 0)).toBe(true)
    expect(filterSystems(rows, 'problem', '')).toHaveLength(counts.problem)
    expect(filterSystems(rows, 'all', 'goo').map((row) => row.id)).toEqual(['google'])
    expect(filterSystems(rows, 'all', 'jira')).toEqual([])
  })

  it('sums the reading for the one line on Acessos', () => {
    const summary = readingSummary(boardExample)
    expect(summary.total).toBe(boardExample.reading.length)
    expect(summary.read + summary.problems).toBe(summary.total)
    expect(summary.latest).toBe('2026-12-15T14:05:00.000Z')
  })

  it('lists the accounts of a system with the person, or the kind when nobody owns it', () => {
    const accounts = systemAccounts(boardWithLeavers, 'google')
    expect(accounts.filter((account) => account.holder !== 'stray').map((account) => account.title)).toEqual([
      'Caio Ventura',
      'Iara Botelho',
      'Lia Fontes',
      'Nina Arruda',
      'Renata Albuquerque',
    ])
    expect(kindCounts(accounts)).toEqual({ company: 3, outside: 0, service: 0 })
    expect(filterAccounts(accounts, 'stray', 'company', 'lara').map((account) => account.detail)).toEqual([
      'lara.m@exemplo.com.br',
    ])
    expect(filterAccounts(accounts, 'person', 'any', '')).toHaveLength(5)
    expect(filterAccounts(accounts, 'stray', 'outside', '')).toEqual([])
    expect(systemAccounts(boardExample, 'nothing')).toEqual([])
  })

  it('renders the table with the reading state and a button per system', () => {
    const html = render()
    expect(html).toContain('Buscar sistema')
    expect(html).toContain('Com conta sem pessoa')
    expect(html).toContain('Com problema')
    expect(html).toContain('aria-label="Ver as contas de Google Workspace"')
    expect(html).toContain('a última leitura falhou')
    expect(html).toContain('O serviço de acessos não tem a credencial do App Store Connect.')
    expect(html).toMatch(/Última leitura (às \d\d:\d\d|em \d\d\/\d\d)/)
    const now = new Date('2026-12-15T18:00:00.000Z')
    expect(latestLine('2026-12-15T14:05:00.000Z', now)).toMatch(/^Última leitura às \d\d:\d\d$/)
    expect(latestLine('2026-12-10T14:05:00.000Z', now)).toBe('Última leitura em 10/12')
  })

  it('takes each system to its own page and keeps the filter in the address', () => {
    expect(render()).toContain('href="/access/systems/google"')
    const strays = render(boardExample, '/access/systems?filter=strays')
    expect(strays).toContain('Google Workspace')
    expect(strays).not.toContain('App Store Connect')
    expect(render(boardExample, '/access/systems?q=goo')).not.toContain('App Store Connect')
  })

  it('shows the accounts of a system on its page, with every filter', () => {
    const html = renderSystem('google')
    expect(html).toContain('Google Workspace')
    for (const text of [
      'Todas',
      'Com pessoa',
      'Sem pessoa',
      'Da empresa',
      'De fora',
      'De serviço',
      'Buscar conta',
    ])
      expect(html).toContain(text)
    expect(html).toContain('lara.m@exemplo.com.br')
  })

  it('offers a field to choose the person only on an account without one', () => {
    const html = renderSystem('google')
    expect(html).toContain('Escolha de quem é cada conta.')
    expect(html).toContain('aria-label="De quem é a conta lara.m@exemplo.com.br"')
    expect(html.match(/De quem é a conta/g)).toHaveLength(3)
    expect(renderSystem('slack', withLinked('slack', []))).not.toContain('De quem é a conta')
  })

  it('shows who linked an account, when, and how to undo it', () => {
    const [first] = boardWithLeavers.people
    const link = {
      accountId: 'account-9',
      label: 'bt-dev',
      personId: first?.id ?? '',
      by: 'Lia Fontes',
      at: '2026-12-15T15:00:00.000Z',
    }
    const board = withLinked('slack', [link])
    const [account, ...others] = systemAccounts(board, 'slack').filter((item) => item.links.length > 0)
    expect(others).toEqual([])
    expect(account).toMatchObject({ holder: 'person', accountId: null, links: [{ label: 'bt-dev' }] })
    expect(filterAccounts(systemAccounts(board, 'slack'), 'all', 'any', 'BT-DEV')).toEqual([account])
    const html = renderSystem('slack', board)
    expect(html).toContain('bt-dev, ligada por Lia Fontes em 15/12/2026')
    expect(html).toContain('aria-label="Desfazer a ligação da conta bt-dev"')
    expect(ownerLine({ ...link, by: null })).toBe('bt-dev, ligada em 15/12/2026')
  })

  it('keeps an account of the team apart from the people and from the accounts without one', () => {
    const link = {
      accountId: 'account-9',
      label: 'shared-login',
      personId: null,
      by: 'Lia Fontes',
      at: '2026-12-15T15:00:00.000Z',
    }
    const board = withLinked('slack', [link])
    const accounts = systemAccounts(board, 'slack')
    expect(filterAccounts(accounts, 'team', 'any', '').map((account) => account.title)).toEqual([
      'shared-login',
    ])
    expect(holderCounts(accounts)).toMatchObject({ team: 1, stray: 0 })
    const html = renderSystem('slack', board)
    expect(html).toContain('Do time')
    expect(html).toContain('Conta do time, marcada por Lia Fontes em 15/12/2026')
    expect(html).toContain('aria-label="Desfazer a ligação da conta shared-login"')
    expect(renderSystem('google')).not.toContain('Do time')
    expect(ownerLine({ ...link, by: null })).toBe('Conta do time, marcada em 15/12/2026')
  })

  it('lists everyone to choose from, with the position and who already left', () => {
    const options = ownerOptions(boardWithLeavers)
    const [team, ...others] = options
    expect(team).toMatchObject({ value: 'team', label: 'Conta do time' })
    expect(others).toHaveLength(boardWithLeavers.people.length + 1)
    expect(options.find((option) => option.value === 'p-davi')).toEqual({
      value: 'p-davi',
      label: 'Davi Sarmento, Dados (saiu)',
      name: 'Davi Sarmento',
    })
    expect(others.map((option) => option.label)).toEqual(
      [...others.map((option) => option.label)].sort((a, b) => a.localeCompare(b, 'pt-BR')),
    )
    const left = boardWithLeavers.people.filter((row) => row.status === 'offboarded').map((row) => row.id)
    expect(left.length).toBeGreaterThan(0)
    expect(
      options
        .filter((option) => option.label.endsWith('(saiu)'))
        .map((option) => option.value)
        .sort(),
    ).toEqual([...left, 'p-davi'].sort())
  })

  it('explains a failed reading and offers to read again', () => {
    const failed = systemRows(boardExample).find((row) => row.state === 'failed')
    const html = renderSystem(failed?.id ?? '', boardExample)
    expect(html).toContain('A leitura não trouxe as contas')
    expect(html).toContain('Ler de novo')
  })

  it('leads back to the filtered list when the system is gone', () => {
    const html = renderSystem('nothing')
    expect(html).toContain('Este sistema não está na lista')
    expect(html).toContain('href="/access/systems?filter=strays"')
  })

  it('says when nothing was read yet', () => {
    expect(render({ ...boardExample, reading: [] })).toContain('Nenhum sistema lido ainda.')
  })
})

describe('leftovers view', () => {
  it('puts the accounts by e-mail first, newest exit first, and the ones by name last', () => {
    const entries = leftoverEntries(boardWithLeavers)
    expect(entries.map((entry) => [entry.name, entry.system, entry.by])).toEqual([
      ['Renata Albuquerque', 'CRM', 'email'],
      ['Renata Albuquerque', 'Google', 'email'],
      ['Hugo Matarazzo', 'Slack', 'email'],
      ['Tomás Ribas', 'Metabase', 'name'],
    ])
    expect(leftoverPeopleRows(entries).map((person) => [person.name, person.systems])).toEqual([
      ['Renata Albuquerque', ['CRM', 'Google']],
      ['Hugo Matarazzo', ['Slack']],
      ['Tomás Ribas', ['Metabase']],
    ])
    expect(heroPeople(entries, 2).map((person) => person.name)).toEqual(['Renata Albuquerque', 'Tomás Ribas'])
  })

  it('puts an account linked by hand with the exact ones, but never calls it an e-mail match', () => {
    const [entry] = boardWithLeavers.leftovers.accounts
    const board = {
      ...boardWithLeavers,
      leftovers: {
        ...boardWithLeavers.leftovers,
        accounts: [
          {
            personId: entry?.personId ?? '',
            systemId: 'google',
            held: [
              { account: 'namesake', by: 'name' as const },
              { account: 'bt-dev', by: 'link' as const },
            ],
          },
        ],
      },
    }
    const entries = leftoverEntries(board)
    expect(entries.map((item) => [item.account, item.by])).toEqual([['bt-dev', 'link']])
    expect(leftoverPeopleRows(entries).map((person) => person.by)).toEqual(['link'])
  })

  it('skips an account whose person is gone and dates an old exit with the year', () => {
    const board = {
      ...boardExample,
      leftovers: {
        ...boardExample.leftovers,
        accounts: [{ personId: 'p-gone', systemId: 'google', held: [] }],
      },
    }
    expect(leftoverEntries(board)).toEqual([])
    expect(leftDate('2025-11-09', new Date('2026-12-21T12:00:00Z'))).toBe('9 de nov de 2025')
    expect(leftDate('2026-12-14', new Date('2026-12-21T12:00:00Z'))).not.toContain('2026')
    expect(leftDate(null)).toBe('sem data')
  })
})
