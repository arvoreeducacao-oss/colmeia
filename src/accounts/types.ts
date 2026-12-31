export const readSystemIds = [
  'google',
  'github',
  'aws',
  'slack',
  'metabase',
  'posthog',
  'glitchtip',
  'hubspot',
  'cloudflare',
  'crm',
  'polen',
  'propolis',
  'dokploy',
  'clickhouse',
  'cloudflare-zero-trust',
  'pritunl',
  'signoz',
  'mysql',
  'onepassword',
  'app-store-connect',
  'google-play',
] as const

export const executorReadSystemIds = [
  'dokploy',
  'clickhouse',
  'cloudflare-zero-trust',
  'pritunl',
  'signoz',
  'mysql',
  'onepassword',
  'app-store-connect',
  'google-play',
  'posthog',
] as const satisfies readonly (typeof readSystemIds)[number][]

export type KnownSystemId = (typeof readSystemIds)[number]

export const isKnownSystem = (id: string): id is KnownSystemId =>
  (readSystemIds as readonly string[]).includes(id)

export const personalAccountSystemIds: ReadonlySet<string> = new Set<KnownSystemId>(['app-store-connect'])

export const ownLoginSystemIds: ReadonlySet<string> = new Set<KnownSystemId>(['github', 'app-store-connect'])

export type ExternalAccount = {
  id: string
  emails: string[]
  name: string | null
  login: string | null
  active: boolean
  photoUrl?: string | null
  title?: string | null
  createdAt?: string | null
  guest?: boolean
  onlyInExtraOrg?: boolean
}

export type LinkedAccount = { systemId: string; accountId: string; personId: string | null }

export type AccountReader = {
  systemId: string
  read(): Promise<ExternalAccount[]>
}

export type ReadState = 'off' | 'ok' | 'failed'

export type SystemReading = {
  systemId: string
  state: ReadState
  readAt: string | null
  failedAt: string | null
  accounts: ExternalAccount[] | null
  reason?: string | null
  partial?: boolean
}

export class ReadingUnavailable extends Error {
  constructor(readonly reason: string) {
    super(reason)
    this.name = 'ReadingUnavailable'
  }
}

export class PartialReading extends Error {
  constructor(
    readonly reason: string,
    readonly accounts: ExternalAccount[],
  ) {
    super(reason)
    this.name = 'PartialReading'
  }
}

export type ReaderError = Error & { status?: number }

export function readerError(system: string, step: string, status: number): ReaderError {
  const error: ReaderError = new Error(`${system} ${step} failed with status ${status}`)
  error.status = status
  return error
}
