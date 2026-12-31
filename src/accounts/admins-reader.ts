import { z } from 'zod'
import { fullName, getJson } from './http.js'
import type { AccountReader, ExternalAccount } from './types.js'

export const ADMINS_READ_TIMEOUT_MS = 90_000

export type AdminsReaderConfig = { baseUrl: string; apiKey: string }

const answerSchema = z.object({
  admins: z.array(z.object({ userId: z.number(), email: z.string(), name: z.string().nullable() })),
})

export function createAdminsReader(
  systemId: string,
  config: AdminsReaderConfig,
  fetcher: typeof fetch = fetch,
): AccountReader {
  return {
    systemId,
    async read() {
      const { data } = await getJson({
        system: systemId,
        step: 'admins',
        url: `${config.baseUrl}/internal/colmeia/admins`,
        headers: { 'x-api-key': config.apiKey },
        schema: answerSchema,
        fetcher,
        timeoutMs: ADMINS_READ_TIMEOUT_MS,
      })
      return data.admins.map(
        (admin): ExternalAccount => ({
          id: String(admin.userId),
          emails: admin.email ? [admin.email] : [],
          name: fullName(admin.name),
          login: null,
          active: true,
        }),
      )
    },
  }
}
