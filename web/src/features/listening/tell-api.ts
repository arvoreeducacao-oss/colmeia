import { z } from 'zod'
import { type PageError, reportStatuses } from '../../../../src/listening/public.js'

const pagePath = '/public/listening'

const errorCodes = ['empty', 'keep_one', 'no_recipients', 'not_found'] as const satisfies readonly PageError[]
const errorSchema = z.object({ error: z.enum(errorCodes) })
const readersSchema = z.object({ recipients: z.array(z.object({ id: z.string(), name: z.string() })) })
const codesSchema = z.object({ protocol: z.string(), key: z.string() })
const viewSchema = z.object({
  protocol: z.string(),
  status: z.enum(reportStatuses),
  receivedOn: z.string(),
  content: z.string(),
  messages: z.array(
    z.object({ author: z.enum(['reporter', 'recipient']), text: z.string(), at: z.string() }),
  ),
})

export type Reader = z.infer<typeof readersSchema>['recipients'][number]
export type Codes = z.infer<typeof codesSchema>
export type FollowedReport = z.infer<typeof viewSchema>

export class TellError extends Error {
  constructor(readonly code: PageError | null) {
    super('the listening page refused the request')
  }
}

type Fields = readonly (readonly [string, string])[]

async function ask<Schema extends z.ZodType>(
  path: string,
  schema: Schema,
  { fields, signal, fetcher = fetch }: { fields?: Fields; signal?: AbortSignal; fetcher?: typeof fetch },
): Promise<z.infer<Schema>> {
  const response = await fetcher(`${pagePath}${path}`, {
    method: fields ? 'POST' : 'GET',
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
    cache: 'no-store',
    headers: { accept: 'application/json' },
    body: fields ? new URLSearchParams(fields.map(([name, value]) => [name, value])) : undefined,
    signal,
  })
  const body: unknown = await response.json().catch(() => null)
  if (!response.ok) throw new TellError(errorSchema.safeParse(body).data?.error ?? null)
  return schema.parse(body)
}

export const loadReaders = async (signal?: AbortSignal, fetcher?: typeof fetch): Promise<Reader[]> =>
  (await ask('', readersSchema, { signal, fetcher })).recipients

export const sendReport = (text: string, hidden: readonly string[], fetcher?: typeof fetch) =>
  ask('', codesSchema, { fields: [['text', text], ...hidden.map((id) => ['exclude', id] as const)], fetcher })

const codeFields = ({ protocol, key }: Codes): Fields => [
  ['protocol', protocol],
  ['key', key],
]

export const openReport = (codes: Codes, fetcher?: typeof fetch) =>
  ask('/follow', viewSchema, { fields: codeFields(codes), fetcher })

export const addToReport = (codes: Codes, text: string, fetcher?: typeof fetch) =>
  ask('/follow/messages', viewSchema, { fields: [...codeFields(codes), ['text', text]], fetcher })
