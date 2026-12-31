import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { people } from '../../core/fixtures.js'
import { CoreStore } from '../../core/store.js'
import type { Pool } from '../../db/pool.js'
import { openTestDatabase, testDatabaseUrl } from '../../db/test-database.js'
import { createTestVault } from '../../security/testing.js'
import { testPerson } from '../testing.js'
import { createPostgresTimeOffRepository, declineReasonField } from './postgres.js'
import type { TimeOffRepository } from './repository.js'
import type { DateRange, HeldDecision, TimeOff } from './rules.js'

const team = '00000000-0000-4000-8100-000000000001'

const request = (id: string, overrides: Partial<TimeOff> = {}): TimeOff => ({
  id: `00000000-0000-4000-9200-${id.padStart(12, '0')}`,
  personId: people.analyst,
  kind: 'vacation',
  status: 'pending',
  startDate: '2027-01-11',
  endDate: '2027-01-20',
  requestedStartDate: '2027-01-11',
  requestedEndDate: '2027-01-20',
  requestedBy: people.analyst,
  requestedAt: '2026-12-15T12:00:00.000Z',
  decidedBy: null,
  decidedAt: null,
  sellDays: true,
  thirteenthAdvance: false,
  accrualPeriodId: null,
  soldDays: null,
  ...overrides,
})

describe.skipIf(!testDatabaseUrl)('postgres time off repository', () => {
  let close: () => Promise<void>
  let repository: TimeOffRepository
  let pool: Pool

  beforeAll(async () => {
    const db = await openTestDatabase()
    close = db.close
    pool = db.pool
    const vault = await createTestVault(db.pool)
    const core = new CoreStore(db.pool, vault)
    await core.upsertTeam({ id: team, name: 'Time Exemplo', parentId: null, leadId: null })
    await core.upsertPerson(testPerson(people.manager, 'Carla Teste', null))
    await core.upsertPerson(testPerson(people.analyst, 'Davi Teste', people.manager))
    await core.upsertPerson(testPerson(people.peer, 'Eva Teste', people.manager))
    repository = createPostgresTimeOffRepository(db.pool, vault)
  })

  afterAll(async () => {
    await close()
  })

  it('saves a request and reads it back, then keeps the decision', async () => {
    const pending = request('1')
    await repository.save(pending)
    expect(await repository.get(pending.id)).toEqual(pending)
    const approved = {
      ...pending,
      status: 'approved' as const,
      decidedBy: people.manager,
      decidedAt: '2026-12-16T10:00:00.000Z',
    }
    await repository.save(approved)
    expect(await repository.get(pending.id)).toEqual(approved)
    expect(await repository.get('00000000-0000-4000-9200-999999999999')).toBeUndefined()
    expect(await repository.get('not-an-id')).toBeUndefined()
  })

  it('lists requests of the chosen people by start date', async () => {
    await repository.save(request('2', { startDate: '2026-12-21', endDate: '2026-12-21', kind: 'day_off' }))
    await repository.save(request('3', { personId: people.peer, requestedBy: people.peer }))
    const mine = await repository.listForPeople([people.analyst])
    expect(mine.map((item) => item.startDate)).toEqual(['2026-12-21', '2027-01-11'])
    expect(await repository.listForPeople([])).toEqual([])
    expect((await repository.listForPeople([people.analyst, people.peer])).length).toBe(3)
  })

  it('lists only approved requests that overlap a range', async () => {
    const approved = await repository.listApprovedBetween('2027-01-20', '2027-01-31')
    expect(approved.map((item) => item.id)).toEqual([request('1').id])
    expect(await repository.listApprovedBetween('2027-01-21', '2027-01-31')).toEqual([])
  })

  it('lists approved requests until they are marked as sent to payroll, and marks each once', async () => {
    const waiting = request('31', {
      status: 'approved',
      personId: people.peer,
      startDate: '2027-03-01',
      endDate: '2027-03-10',
    })
    const pending = request('32', { personId: people.peer, startDate: '2027-03-02', endDate: '2027-03-03' })
    await repository.save(waiting)
    await repository.save(pending)
    const unsent = (await repository.listUnsentToPayroll()).map((item) => item.id)
    expect(unsent).toContain(waiting.id)
    expect(unsent).not.toContain(pending.id)
    expect(
      await repository.markSentToPayroll([waiting.id, pending.id], people.manager, '2026-12-18T12:00:00Z'),
    ).toBe(1)
    expect(await repository.markSentToPayroll([waiting.id], people.manager, '2026-12-18T13:00:00Z')).toBe(0)
    expect((await repository.listUnsentToPayroll()).map((item) => item.id)).not.toContain(waiting.id)
    const sent = await repository.listSentToPayroll('2026-12-18T00:00:00Z')
    expect(sent.find((item) => item.timeOff.id === waiting.id)).toMatchObject({
      sentAt: '2026-12-18T12:00:00.000Z',
      sentBy: people.manager,
      timeOff: { personId: people.peer, startDate: '2027-03-01' },
    })
    expect(await repository.listSentToPayroll('2026-12-19T00:00:00Z')).toEqual([])
    await repository.save({ ...waiting })
    expect((await repository.listUnsentToPayroll()).map((item) => item.id)).not.toContain(waiting.id)
  })

  it('leaves vacations imported from the old tool out of the payroll queue', async () => {
    const imported = request('33', {
      status: 'approved',
      personId: people.peer,
      startDate: '2027-04-05',
      endDate: '2027-04-14',
    })
    await repository.save(imported)
    expect((await repository.listUnsentToPayroll()).map((item) => item.id)).toContain(imported.id)
    await pool.query(
      `INSERT INTO time_off_import_rows (source, kind, record_id, fingerprint) VALUES ('sheet', 'request', $1, 'f')`,
      [imported.id],
    )
    expect((await repository.listUnsentToPayroll()).map((item) => item.id)).not.toContain(imported.id)
  })

  it('reads the payroll periods of a person and keeps the period a request was tied to', async () => {
    const period = '00000000-0000-4000-9300-000000000001'
    await pool.query(
      `INSERT INTO time_off_accrual_periods (id, person_id, start_date, end_date, entitled_days, payroll_taken_days,
         concession_deadline, origin, base_date)
       VALUES ($1, $2, '2025-02-10', '2026-02-09', 30, 12.5, '2027-02-09', 'payroll', '2026-11-30')`,
      [period, people.analyst],
    )
    expect(await repository.listAccrualPeriods([people.analyst, 'not-a-person'])).toEqual([
      {
        id: period,
        personId: people.analyst,
        startDate: '2025-02-10',
        endDate: '2026-02-09',
        entitledDays: 30,
        payrollTakenDays: 12.5,
        concessionDeadline: '2027-02-09',
        baseDate: '2026-11-30',
        origin: 'payroll',
      },
    ])
    await pool.query(
      `INSERT INTO time_off_people (person_id, contract_type, active) VALUES ($1, 'PJ', true)`,
      [people.analyst],
    )
    expect(await repository.listContractTypes([people.analyst, people.peer, 'not-a-person'])).toEqual(
      new Map([[people.analyst, 'PJ']]),
    )
    const tied = request('34', { startDate: '2027-05-03', endDate: '2027-05-12', accrualPeriodId: period })
    await repository.save(tied)
    await repository.save({ ...tied, status: 'approved', accrualPeriodId: null })
    expect((await repository.get(tied.id))?.accrualPeriodId).toBe(period)
  })

  it('sets, changes and clears the team minimum', async () => {
    expect(await repository.getTeamMinimum(team)).toBeNull()
    await repository.setTeamMinimum(team, 2)
    await repository.setTeamMinimum(team, 3)
    expect(await repository.getTeamMinimum(team)).toBe(3)
    await repository.setTeamMinimum(team, null)
    expect(await repository.getTeamMinimum(team)).toBeNull()
    expect(await repository.getTeamMinimum('not-a-team')).toBeNull()
  })

  it('keeps a decision that waits whole, and a reason only with its key', async () => {
    const pending = request('90', { startDate: '2027-06-07', endDate: '2027-06-11' })
    await repository.save(pending)
    const set = (columns: string) =>
      pool.query(`UPDATE time_off_requests SET ${columns} WHERE id = $1`, [pending.id])
    const held = `held_decision = 'approved', held_by = '${people.manager}', held_until = now()`
    await expect(set("held_decision = 'approved'")).rejects.toThrow('time_off_requests_held_check')
    await expect(set(held.replace('approved', 'cancelled'))).rejects.toThrow('held_decision_check')
    await expect(set(`${held}, held_start_date = '2027-06-08'`)).rejects.toThrow('held_dates_check')
    await expect(
      set(
        `${held.replace('approved', 'declined')}, held_start_date = '2027-06-08', held_end_date = '2027-06-11'`,
      ),
    ).rejects.toThrow('held_dates_check')
    await expect(set("held_start_date = '2027-06-08', held_end_date = '2027-06-11'")).rejects.toThrow(
      'held_dates_check',
    )
    await expect(set("sealed_decline_reason = 'x'")).rejects.toThrow('decline_sealed')
    await set(`${held}, held_start_date = '2027-06-08', held_end_date = '2027-06-11'`)
    expect(await repository.get(pending.id)).toMatchObject({
      status: 'pending',
      held: { decision: 'approved', by: people.manager, startDate: '2027-06-08', endDate: '2027-06-11' },
    })
  })

  const until = '2026-12-16T10:00:08.000Z'
  const heldBy = (decision: 'approved' | 'declined', dates: DateRange | null = null): HeldDecision => ({
    decision,
    by: people.manager,
    until,
    startDate: dates?.startDate ?? null,
    endDate: dates?.endDate ?? null,
  })

  it('holds one decision at a time, undoes it in time and settles it once', async () => {
    const pending = request('91', { startDate: '2027-07-05', endDate: '2027-07-09' })
    await repository.save(pending)
    const dates = { startDate: '2027-07-12', endDate: '2027-07-16' }
    const waiting = await repository.hold(pending, heldBy('approved', dates), null)
    expect(waiting).toEqual({ ...pending, held: heldBy('approved', dates) })
    expect(await repository.hold(pending, heldBy('declined'), null)).toBeUndefined()
    expect(await repository.undoHold(pending.id, people.peer, '2026-12-16T10:00:00.000Z')).toBeUndefined()
    expect(await repository.undoHold(pending.id, people.manager, until)).toBeUndefined()
    expect(await repository.undoHold(pending.id, people.manager, '2026-12-16T10:00:07.000Z')).toEqual(pending)
    await repository.hold(pending, heldBy('approved', dates), null)
    const settled = await Promise.all([repository.settleHeld(until), repository.settleHeld(until)])
    expect(settled.flat()).toEqual([
      {
        timeOff: {
          ...pending,
          ...dates,
          status: 'approved',
          decidedBy: people.manager,
          decidedAt: until,
        },
        hasReason: false,
      },
    ])
    expect(await repository.settleHeld(until)).toEqual([])
    expect(await repository.undoHold('not-an-id', people.manager, until)).toBeUndefined()
  })

  it('leaves the decisions whose time did not run out', async () => {
    const pending = request('92', { startDate: '2027-08-02', endDate: '2027-08-06' })
    await repository.save(pending)
    await repository.hold(pending, heldBy('approved'), null)
    expect(await repository.settleHeld('2026-12-16T10:00:07.000Z')).toEqual([])
    expect(await repository.close({ ...pending, status: 'approved' })).toBe(false)
    expect(await repository.close({ ...pending, status: 'cancelled' })).toBe(true)
    expect(await repository.settleHeld(until)).toEqual([])
    expect(await repository.close({ ...pending, status: 'approved' })).toBe(false)
    expect((await repository.get(pending.id))?.status).toBe('cancelled')
  })

  it('seals the reason of a decline, opens it only once declined and audits who read it', async () => {
    const pending = request('93', { startDate: '2027-09-06', endDate: '2027-09-10' })
    await repository.save(pending)
    const reader = { personId: people.analyst, purpose: 'time_off' }
    await repository.hold(pending, heldBy('declined'), 'Fechamento da folha')
    expect(await repository.declineReasons(reader, [pending])).toEqual(new Map())
    expect(await repository.settleHeld(until)).toEqual([
      { timeOff: expect.objectContaining({ id: pending.id, status: 'declined' }), hasReason: true },
    ])
    expect(await repository.declineReasons(reader, [pending])).toEqual(
      new Map([[pending.id, 'Fechamento da folha']]),
    )
    const { rows } = await pool.query(
      `SELECT count(*)::int AS reads FROM read_audit WHERE viewer_id = $1 AND field = $2`,
      [people.analyst, declineReasonField],
    )
    expect(rows).toEqual([{ reads: 1 }])
    const raw = await pool.query<{ sealed: Buffer }>(
      'SELECT sealed_decline_reason AS sealed FROM time_off_requests WHERE id = $1',
      [pending.id],
    )
    expect(raw.rows[0]?.sealed.toString('utf8')).not.toContain('Fechamento')
    const now = request('94', { startDate: '2027-10-04', endDate: '2027-10-08' })
    await repository.save(now)
    expect(await repository.close({ ...now, status: 'declined' }, 'Semana de entrega')).toBe(true)
    expect(await repository.declineReasons(reader, [now])).toEqual(new Map([[now.id, 'Semana de entrega']]))
  })
})
