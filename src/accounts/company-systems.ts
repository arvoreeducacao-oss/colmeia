import { z } from 'zod'
import type { AdminsExecutorConfig } from './admins-executor.js'
import { httpsBase } from './http.js'
import { type InternalUsersConfig, internalUsersConfigOf, systemEnvPrefix } from './internal-users.js'
import { readSystemIds } from './types.js'

const systemSchema = z.strictObject({
  id: z
    .string()
    .regex(/^[a-z0-9][a-z0-9-]{0,39}$/)
    .refine((id) => !(readSystemIds as readonly string[]).includes(id), 'Colmeia already knows this system'),
  name: z.string().trim().min(1).max(60),
  icon: z
    .string()
    .regex(/^[a-z][a-z-]{0,39}$/)
    .nullable()
    .default(null),
  lists: z.enum(['users', 'admins']).default('users'),
})

const systemsSchema = z
  .array(systemSchema)
  .max(20)
  .refine((items) => new Set(items.map((item) => item.id)).size === items.length, 'repeated id')

export type CompanySystem = z.infer<typeof systemSchema> & {
  reader: InternalUsersConfig | null
  executor: AdminsExecutorConfig | null
}

function executorOf(id: string, env: NodeJS.ProcessEnv): AdminsExecutorConfig | null {
  const prefix = systemEnvPrefix(id)
  const url = env[`${prefix}_COLMEIA_URL`]
  const writeKey = env[`${prefix}_COLMEIA_WRITE_KEY`]
  if (!url || !writeKey) return null
  return {
    baseUrl: httpsBase(url, `${prefix}_COLMEIA_URL`),
    writeKey,
    readKey: env[`${prefix}_COLMEIA_KEY`] || null,
  }
}

export function companySystemsOf(env: NodeJS.ProcessEnv): CompanySystem[] {
  if (!env.COMPANY_SYSTEMS?.trim()) return []
  let raw: unknown
  try {
    raw = JSON.parse(env.COMPANY_SYSTEMS)
  } catch {
    throw new Error('COMPANY_SYSTEMS is not valid JSON')
  }
  const parsed = systemsSchema.safeParse(raw)
  if (!parsed.success) throw new Error(`COMPANY_SYSTEMS is not valid: ${z.prettifyError(parsed.error)}`)
  return parsed.data.map((system) => ({
    ...system,
    reader: internalUsersConfigOf(system.id, env),
    executor: system.lists === 'admins' ? executorOf(system.id, env) : null,
  }))
}
