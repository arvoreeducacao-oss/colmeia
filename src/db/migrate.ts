import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { Pool } from './pool.js'

export const migrationsDir = fileURLToPath(new URL('./migrations', import.meta.url))

const BASE = '0001_base.sql'
const FOLDED_UNTIL = '0109_room_holds.sql'

export async function migrate(pool: Pool, dir: string = migrationsDir): Promise<string[]> {
  await pool.query(
    'CREATE TABLE IF NOT EXISTS schema_migrations (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())',
  )
  const applied = new Set(
    (await pool.query<{ name: string }>('SELECT name FROM schema_migrations')).rows.map((row) => row.name),
  )
  const files = readdirSync(dir)
  if (files.includes(BASE) && applied.size > 0 && !applied.has(BASE)) {
    if (!applied.has(FOLDED_UNTIL))
      throw new Error(`This database stopped before ${FOLDED_UNTIL}. Finish its old migrations first.`)
    await pool.query('INSERT INTO schema_migrations (name) VALUES ($1)', [BASE])
    applied.add(BASE)
  }
  const pending = files
    .filter((file) => file.endsWith('.sql') && !applied.has(file))
    .sort()
  for (const file of pending) {
    const client = await pool.connect()
    try {
      await client.query('BEGIN')
      await client.query(readFileSync(join(dir, file), 'utf8'))
      await client.query('INSERT INTO schema_migrations (name) VALUES ($1)', [file])
      await client.query('COMMIT')
    } catch (error) {
      await client.query('ROLLBACK')
      throw error
    } finally {
      client.release()
    }
  }
  return pending
}
