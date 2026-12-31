import { describe, expect, it } from 'vitest'
import { AccountReadings } from '../accounts/readings.js'
import type { ExternalAccount } from '../accounts/types.js'
import { createAccessModule } from './index.js'
import type { AccessExecutor } from './ports.js'
import type { AccessBoard } from './service.js'
import {
  asViewer,
  employee,
  ids,
  memoryPeople,
  memoryTimeline,
  peopleTeam,
  person,
  positions,
} from './testing.js'

const account = (id: string, extra: Partial<ExternalAccount> = {}): ExternalAccount => ({
  id,
  emails: [],
  name: null,
  login: null,
  active: true,
  ...extra,
})

async function setup(executors: AccessExecutor[] = []) {
  const people = memoryPeople([
    person(ids.peopleLead, 'Lia Fontes', { preferredName: 'Lia' }),
    person(ids.bruno, 'Bruno Tavares', { positionId: positions[0]?.id ?? null }),
    person(ids.ana, 'Ana Prado', { status: 'offboarded', endDate: '2026-12-01' }),
  ])
  const readings = new AccountReadings({
    readers: [
      {
        systemId: 'github',
        read: async () => [
          account('101', { login: 'bt-dev' }),
          account('102', { login: 'aprado-dev' }),
          account('103', { login: 'liaf', emails: ['lia.fontes@example.com'] }),
        ],
      },
      { systemId: 'dokploy', read: async () => [account('101', { emails: ['bt@personal.test'] })] },
    ],
    now: () => new Date('2026-12-15T14:00:00.000Z'),
  })
  await readings.refresh()
  const access = createAccessModule({
    people,
    timeline: memoryTimeline(),
    readings,
    executors,
    now: () => new Date('2026-12-15T15:00:00.000Z'),
    log: () => {},
  })
  const link = async (body: unknown, viewer = peopleTeam) =>
    (
      await asViewer(access.routes, viewer).request('/links', {
        method: 'PUT',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
      })
    ).status
  const board = async () =>
    (await (await asViewer(access.routes, peopleTeam).request('/board')).json()) as AccessBoard
  const github = async () => (await board()).reading.find((item) => item.id === 'github')
  return { access, link, board, github }
}

describe('account links', () => {
  it('gives an account without a person to the one the people team chose and says who did it', async () => {
    const { access, link, board, github } = await setup()
    expect((await github())?.strays.map((stray) => [stray.id, stray.label])).toEqual([
      ['102', 'aprado-dev'],
      ['101', 'bt-dev'],
    ])
    expect(await link({ systemId: 'github', accountId: '101', owner: ids.bruno })).toBe(204)
    const after = await board()
    const reading = after.reading.find((item) => item.id === 'github')
    expect(reading?.strays.map((stray) => stray.id)).toEqual(['102'])
    expect(reading?.linked).toEqual([
      { accountId: '101', label: 'bt-dev', personId: ids.bruno, by: 'Lia', at: '2026-12-15T15:00:00.000Z' },
    ])
    expect(after.people.find((row) => row.id === ids.bruno)?.cells).toMatchObject({ github: 'has' })
    expect(after.reading.find((item) => item.id === 'dokploy')?.strays.map((stray) => stray.id)).toEqual([
      '101',
    ])
    expect(await access.accountLinks()).toMatchObject([
      { systemId: 'github', accountId: '101', personId: ids.bruno, linkedBy: ids.peopleLead },
    ])
  })

  it('lists the linked account of someone who left as an account to remove', async () => {
    const { link, board } = await setup()
    const before = await board()
    expect(before.leftovers.accounts).toEqual([])
    expect(before.people.map((row) => row.id)).not.toContain(ids.ana)
    expect(before.former).toEqual([{ id: ids.ana, name: 'Ana Prado', positionId: null }])
    await link({ systemId: 'github', accountId: '102', owner: ids.ana })
    const after = await board()
    expect(after.leftovers.accounts).toEqual([
      { personId: ids.ana, systemId: 'github', held: [{ account: 'aprado-dev', by: 'link' }] },
    ])
    expect(after.former).toEqual([])
  })

  it('marks an account a team shares, which is nobody and leaves the list without a person', async () => {
    const { access, link, board } = await setup()
    expect(await link({ systemId: 'github', accountId: '101', owner: 'team' })).toBe(204)
    const after = await board()
    const reading = after.reading.find((item) => item.id === 'github')
    expect(reading?.strays.map((stray) => stray.id)).toEqual(['102'])
    expect(reading?.linked).toMatchObject([{ accountId: '101', label: 'bt-dev', personId: null, by: 'Lia' }])
    expect(after.people.find((row) => row.id === ids.bruno)?.cells).toMatchObject({ github: 'none' })
    expect(await access.accountLinks()).toMatchObject([{ accountId: '101', personId: null }])
    expect(await link({ systemId: 'github', accountId: '101', owner: null })).toBe(204)
    expect(await access.accountLinks()).toEqual([])
  })

  it('counts the accounts to check before an invite, only where the Colmeia invites and people bring a login', async () => {
    const inviter = (systemId: string): AccessExecutor => ({
      systemId,
      grant: async () => ({ outcome: 'created', accountRef: 'ref' }),
      revoke: async () => ({ outcome: 'absent' }),
    })
    const countsOf = async (ctx: Awaited<ReturnType<typeof setup>>) =>
      Object.fromEntries((await ctx.board()).reading.map((item) => [item.id, item.checkBeforeInvite]))
    expect(await countsOf(await setup())).toMatchObject({ github: 0, dokploy: 0 })
    const inviting = await setup([inviter('github'), inviter('dokploy')])
    expect(await countsOf(inviting)).toMatchObject({ github: 2, dokploy: 0 })
    await inviting.link({ systemId: 'github', accountId: '101', owner: ids.bruno })
    await inviting.link({ systemId: 'github', accountId: '102', owner: 'team' })
    expect(await countsOf(inviting)).toMatchObject({ github: 0 })
  })

  it('undoes a link once and lets the account go to someone else', async () => {
    const { link, github } = await setup()
    await link({ systemId: 'github', accountId: '101', owner: ids.ana })
    expect(await link({ systemId: 'github', accountId: '101', owner: null })).toBe(204)
    expect((await github())?.linked).toEqual([])
    expect((await github())?.strays.map((stray) => stray.id)).toEqual(['102', '101'])
    expect(await link({ systemId: 'github', accountId: '101', owner: null })).toBe(404)
    expect(await link({ systemId: 'github', accountId: '101', owner: ids.bruno })).toBe(204)
    expect((await github())?.linked).toMatchObject([{ accountId: '101', personId: ids.bruno }])
  })

  it('links only an account without a person, to a person who exists, and only for the people team', async () => {
    const { access, link } = await setup()
    const asked = { systemId: 'github', accountId: '101', owner: ids.bruno }
    expect(await link(asked, employee)).toBe(403)
    expect(await link({ ...asked, owner: null }, employee)).toBe(403)
    expect(await link({ ...asked, accountId: '103' })).toBe(404)
    expect(await link({ ...asked, accountId: '999' })).toBe(404)
    expect(await link({ ...asked, systemId: 'slack' })).toBe(404)
    expect(await link({ ...asked, owner: ids.gustavo })).toBe(422)
    expect(await link({ ...asked, owner: 'someone' })).toBe(400)
    expect(await link({ systemId: 'github', accountId: '101' })).toBe(400)
    expect(await access.accountLinks()).toEqual([])
    expect(await link(asked)).toBe(204)
    expect(await link({ ...asked, owner: ids.ana })).toBe(404)
  })

  it('refuses the second of two people linked at the same time', async () => {
    const { access, link } = await setup()
    const answers = await Promise.all([
      link({ systemId: 'github', accountId: '101', owner: ids.bruno }),
      link({ systemId: 'github', accountId: '101', owner: ids.ana }),
    ])
    expect([...answers].sort()).toEqual([204, 409])
    expect(await access.accountLinks()).toHaveLength(1)
  })
})
