import { randomUUID } from 'node:crypto'
import { copyFileSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { migrate, migrationsDir } from './migrate.js'
import { createPool, type Pool } from './pool.js'
import { testDatabaseUrl } from './test-database.js'

const base = '0001_base.sql'

describe.skipIf(!testDatabaseUrl)('the base migration', () => {
  let admin: Pool
  let pool: Pool
  let schema: string
  let dir: string

  const recorded = async () =>
    (await pool.query<{ name: string }>('SELECT name FROM schema_migrations ORDER BY name')).rows.map(
      (row) => row.name,
    )
  const hasPeople = async () =>
    (await pool.query<{ found: boolean }>(`SELECT to_regclass('${schema}.people') IS NOT NULL AS found`))
      .rows[0]?.found
  const startWith = async (names: string[]) => {
    await pool.query(
      'CREATE TABLE schema_migrations (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())',
    )
    for (const name of names) await pool.query('INSERT INTO schema_migrations (name) VALUES ($1)', [name])
  }

  beforeEach(async () => {
    schema = `test_${randomUUID().replaceAll('-', '')}`
    dir = mkdtempSync(join(tmpdir(), 'base-'))
    copyFileSync(join(migrationsDir, base), join(dir, base))
    admin = createPool(testDatabaseUrl as string)
    await admin.query(`CREATE SCHEMA ${schema}`)
    pool = createPool(testDatabaseUrl as string, { searchPath: schema })
  })

  afterEach(async () => {
    await pool.end()
    await admin.query(`DROP SCHEMA ${schema} CASCADE`)
    await admin.end()
    rmSync(dir, { recursive: true })
  })

  it('creates an empty database once', async () => {
    expect(await migrate(pool, dir)).toEqual([base])
    expect(await hasPeople()).toBe(true)
    expect(await migrate(pool, dir)).toEqual([])
  })

  it('is recorded, and not run, in a database that already has what it folds', async () => {
    await startWith(['0001_core.sql', '0109_room_holds.sql'])
    expect(await migrate(pool, dir)).toEqual([])
    expect(await recorded()).toEqual([base, '0001_core.sql', '0109_room_holds.sql'])
    expect(await hasPeople()).toBe(false)
  })

  it('refuses a database that stopped before the last migration it folds', async () => {
    await startWith(['0001_core.sql', '0108_room_calendar.sql'])
    await expect(migrate(pool, dir)).rejects.toThrow('0109_room_holds.sql')
    expect(await recorded()).toEqual(['0001_core.sql', '0108_room_calendar.sql'])
  })
})
