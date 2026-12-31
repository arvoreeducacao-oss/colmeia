import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { people } from '../core/fixtures.js'
import { CoreStore } from '../core/store.js'
import type { Pool } from '../db/pool.js'
import { openTestDatabase, testDatabaseUrl } from '../db/test-database.js'
import { createTestVault } from '../security/testing.js'
import type { AccessTask, Grant } from './model.js'
import { createPostgresAccessRepository } from './postgres.js'
import type { AccessRepository } from './repository.js'
import { AccessService } from './service.js'

const positions = {
  analyst: '00000000-0000-4000-8200-000000000001',
  lead: '00000000-0000-4000-8200-000000000002',
}

const person = (id: string, name: string) => ({
  id,
  name,
  preferredName: null,
  workEmail: `${name.toLowerCase()}@example.com`,
  positionId: positions.analyst,
  teamId: null,
  leaderId: null,
  status: 'active' as const,
  startDate: null,
  endDate: null,
})

const grant = (id: string, overrides: Partial<Grant> = {}): Grant => ({
  id: `00000000-0000-4000-9300-${id.padStart(12, '0')}`,
  personId: people.analyst,
  systemId: 'mail',
  scope: null,
  source: 'package',
  positionId: positions.analyst,
  status: 'active',
  grantedAt: '2026-12-01T12:00:00.000Z',
  revokedAt: null,
  accountRef: null,
  ...overrides,
})

const task = (id: string, overrides: Partial<AccessTask> = {}): AccessTask => ({
  id: `00000000-0000-4000-9400-${id.padStart(12, '0')}`,
  personId: people.analyst,
  systemId: 'chat',
  action: 'grant',
  reason: 'joined',
  scope: 'Editor',
  fromPositionId: null,
  status: 'open',
  state: 'open',
  error: null,
  createdAt: '2026-12-01T12:00:00.000Z',
  closedAt: null,
  closedBy: null,
  ...overrides,
})

describe.skipIf(!testDatabaseUrl)('postgres access repository', () => {
  let close: () => Promise<void>
  let repository: AccessRepository
  let pool: Pool

  beforeAll(async () => {
    const db = await openTestDatabase()
    close = db.close
    pool = db.pool
    const core = new CoreStore(db.pool, await createTestVault(db.pool))
    await core.upsertPosition({ id: positions.analyst, title: 'Analista', level: null, track: 'individual' })
    await core.upsertPosition({ id: positions.lead, title: 'Liderança', level: null, track: 'leadership' })
    await core.upsertPerson(person(people.analyst, 'Davi'))
    await core.upsertPerson(person(people.peopleTeam, 'Gente'))
    repository = createPostgresAccessRepository(db.pool)
  })

  afterAll(async () => {
    await close()
  })

  it('saves systems and updates them by id', async () => {
    await repository.saveSystem({ id: 'mail', name: 'Correio', icon: null })
    await repository.saveSystem({ id: 'chat', name: 'Chat', icon: 'chat' })
    await repository.saveSystem({ id: 'mail', name: 'E-mail', icon: 'envelope' })
    expect(await repository.listSystems()).toEqual([
      { id: 'chat', name: 'Chat', icon: 'chat' },
      { id: 'mail', name: 'E-mail', icon: 'envelope' },
    ])
  })

  it('replaces the items of a package and keeps an empty package', async () => {
    await repository.savePackage({
      positionId: positions.analyst,
      items: [
        { systemId: 'mail', scope: null },
        { systemId: 'chat', scope: 'Editor' },
      ],
    })
    await repository.savePackage({ positionId: positions.lead, items: [{ systemId: 'mail', scope: null }] })
    await repository.savePackage({ positionId: positions.lead, items: [] })
    await repository.savePackage({
      positionId: positions.analyst,
      items: [
        { systemId: 'chat', scope: 'Admin' },
        { systemId: 'mail', scope: null },
      ],
    })
    const packages = await repository.listPackages()
    expect(packages).toHaveLength(2)
    expect(packages).toContainEqual({
      positionId: positions.analyst,
      items: [
        { systemId: 'chat', scope: 'Admin' },
        { systemId: 'mail', scope: null },
      ],
    })
    expect(packages).toContainEqual({ positionId: positions.lead, items: [] })
  })

  it('saves grants and lists them for everyone or one person', async () => {
    await repository.saveGrant(grant('1'))
    await repository.saveGrant(
      grant('2', { personId: people.peopleTeam, source: 'manual', positionId: null }),
    )
    const revoked = grant('1', { status: 'revoked', revokedAt: '2026-12-10T12:00:00.000Z' })
    await repository.saveGrant(revoked)
    expect(await repository.listGrants(people.analyst)).toEqual([revoked])
    expect(await repository.listGrants()).toHaveLength(2)
    expect(await repository.listGrants('not-a-person')).toEqual([])
  })

  it('saves tasks, closes them and filters by person and status', async () => {
    await repository.saveTask(task('1'))
    await repository.saveTask(
      task('2', {
        action: 'revoke',
        reason: 'offboarded',
        systemId: 'mail',
        scope: null,
        fromPositionId: positions.analyst,
      }),
    )
    await repository.saveTask(task('3', { personId: people.peopleTeam }))
    const done = task('1', {
      status: 'done',
      closedAt: '2026-12-02T12:00:00.000Z',
      closedBy: people.peopleTeam,
    })
    await repository.saveTask(done)
    expect(await repository.getTask(done.id)).toEqual(done)
    expect(await repository.getTask('not-a-task')).toBeUndefined()
    expect((await repository.listTasks({ status: 'open' })).map((item) => item.id)).toEqual([
      task('2').id,
      task('3').id,
    ])
    expect((await repository.listTasks({ personId: people.analyst })).map((item) => item.id).sort()).toEqual(
      [task('1').id, task('2').id].sort(),
    )
    expect(await repository.listTasks({ personId: people.analyst, status: 'dismissed' })).toEqual([])
    expect(await repository.listTasks()).toHaveLength(3)
  })

  it('keeps one revocation approval per person, replaces it and deletes it', async () => {
    const approval = {
      personId: people.analyst,
      approvedBy: people.peopleTeam,
      approvedAt: '2026-12-01T12:00:00.000Z',
    }
    expect(await repository.getRevocationApproval(people.analyst)).toBeUndefined()
    await repository.saveRevocationApproval(approval)
    await repository.saveRevocationApproval({ ...approval, approvedAt: '2026-12-02T12:00:00.000Z' })
    expect(await repository.getRevocationApproval(people.analyst)).toEqual({
      ...approval,
      approvedAt: '2026-12-02T12:00:00.000Z',
    })
    await repository.deleteRevocationApproval(people.analyst)
    expect(await repository.getRevocationApproval(people.analyst)).toBeUndefined()
  })

  it('keeps the accounts marked as external, and who marked them first', async () => {
    const outsider = {
      email: 'guest@example.com',
      markedBy: people.peopleTeam,
      markedAt: '2026-12-22T12:00:00.000Z',
    }
    await repository.saveOutsider(outsider)
    await repository.saveOutsider({ ...outsider, markedAt: '2026-12-23T12:00:00.000Z' })
    expect(await repository.listOutsiders()).toEqual([outsider])
    await repository.deleteOutsider(outsider.email)
    expect(await repository.listOutsiders()).toEqual([])
  })

  it('links an account to one person at a time and keeps who linked it and who undid it', async () => {
    const link = {
      id: '00000000-0000-4000-9500-000000000001',
      systemId: 'code',
      accountId: '4021',
      personId: people.analyst,
      linkedBy: people.peopleTeam,
      linkedAt: '2026-12-22T12:00:00.000Z',
    }
    const again = { ...link, id: '00000000-0000-4000-9500-000000000002', personId: people.peopleTeam }
    const undo = {
      systemId: link.systemId,
      accountId: link.accountId,
      unlinkedBy: people.peopleTeam,
      unlinkedAt: '2026-12-23T12:00:00.000Z',
    }
    expect(await repository.saveAccountLink(link)).toBe(true)
    expect(await repository.saveAccountLink(again)).toBe(false)
    expect(await repository.listAccountLinks()).toEqual([link])
    expect(await repository.endAccountLink(undo)).toBe(true)
    expect(await repository.endAccountLink(undo)).toBe(false)
    expect(await repository.listAccountLinks()).toEqual([])
    expect(await repository.saveAccountLink(again)).toBe(true)
    expect(await repository.listAccountLinks()).toEqual([again])
    const { rows } = await pool.query(
      'SELECT person_id, linked_by, unlinked_by FROM access_account_links ORDER BY id',
    )
    expect(rows).toEqual([
      { person_id: people.analyst, linked_by: people.peopleTeam, unlinked_by: people.peopleTeam },
      { person_id: people.peopleTeam, linked_by: people.peopleTeam, unlinked_by: null },
    ])
  })

  it('keeps an account a team shares without a person', async () => {
    const shared = {
      id: '00000000-0000-4000-9500-000000000003',
      systemId: 'chat',
      accountId: 'shared-1',
      personId: null,
      linkedBy: people.peopleTeam,
      linkedAt: '2026-12-22T12:00:00.000Z',
    }
    expect(await repository.saveAccountLink(shared)).toBe(true)
    expect(await repository.saveAccountLink({ ...shared, personId: people.analyst })).toBe(false)
    expect((await repository.listAccountLinks()).find((link) => link.accountId === 'shared-1')).toEqual(
      shared,
    )
  })

  it('reads the pending and granted access of a person from the tables', async () => {
    await repository.saveGrant(grant('4', { systemId: 'chat' }))
    await repository.saveTask(task('5', { systemId: 'mail' }))
    await repository.saveTask(task('6', { systemId: 'mail', status: 'dismissed' }))
    const service = new AccessService({
      repository,
      people: { listPeople: async () => [], listPositions: async () => [] },
      timeline: { appendEvent: async (event) => ({ ...event, id: event.id ?? 'event' }) },
    })
    expect(await service.personAccess(people.analyst)).toEqual({
      pending: [{ systemId: 'mail', name: 'E-mail', state: 'open' }],
      granted: [{ systemId: 'chat', name: 'Chat' }],
    })
    expect(await service.personAccess(people.peopleTeam)).toEqual({
      pending: [{ systemId: 'chat', name: 'Chat', state: 'open' }],
      granted: [{ systemId: 'mail', name: 'E-mail' }],
    })
    expect(await service.personAccess('not-a-person')).toEqual({ pending: [], granted: [] })
  })
})
