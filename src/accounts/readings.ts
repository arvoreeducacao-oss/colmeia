import { type MatchedPerson, type MatchKind, matchAccounts } from './match.js'
import {
  type AccountReader,
  type ExternalAccount,
  isKnownSystem,
  type KnownSystemId,
  type LinkedAccount,
  ownLoginSystemIds,
  PartialReading,
  personalAccountSystemIds,
  ReadingUnavailable,
  type ReadState,
  readSystemIds,
  type SystemReading,
} from './types.js'

export type SystemLabel = { name: string; icon: string | null }

export const readSystemLabels: Record<KnownSystemId, SystemLabel> = {
  google: { name: 'Google Workspace', icon: 'google-logo' },
  github: { name: 'GitHub', icon: 'github-logo' },
  aws: { name: 'AWS', icon: 'cloud' },
  slack: { name: 'Slack', icon: 'slack-logo' },
  metabase: { name: 'Metabase', icon: 'chart-bar' },
  posthog: { name: 'PostHog', icon: 'chart-line-up' },
  glitchtip: { name: 'GlitchTip', icon: 'bug' },
  hubspot: { name: 'HubSpot', icon: 'handshake' },
  cloudflare: { name: 'Cloudflare', icon: 'shield-check' },
  crm: { name: 'CRM', icon: 'handshake' },
  polen: { name: 'Pólen', icon: 'flower' },
  propolis: { name: 'Própolis', icon: 'kanban' },
  dokploy: { name: 'Dokploy', icon: 'rocket' },
  clickhouse: { name: 'ClickHouse', icon: 'database' },
  'cloudflare-zero-trust': { name: 'Cloudflare Zero Trust', icon: 'shield-check' },
  pritunl: { name: 'Pritunl', icon: 'lock' },
  signoz: { name: 'SigNoz', icon: 'pulse' },
  mysql: { name: 'Banco de dados', icon: 'database' },
  onepassword: { name: '1Password', icon: 'key' },
  'app-store-connect': { name: 'App Store Connect', icon: 'app-store' },
  'google-play': { name: 'Google Play Console', icon: 'google-play' },
}

export type StrayKind = 'company' | 'outside' | 'service'

export type Stray = { id: string; label: string; name: string | null; kind: StrayKind }

export type LinkView = { accountId: string; label: string; personId: string | null }

export type ReadSystemView = {
  id: string
  name: string
  icon: string | null
  state: ReadState
  readAt: string | null
  reason: string | null
  partial: boolean
  accounts: number
  holders: ReadonlySet<string>
  heldAs: ReadonlyMap<string, HeldAccount[]>
  strays: Stray[]
  unclaimed: number
  linked: LinkView[]
}

export type UnregisteredAccount = {
  email: string
  name: string | null
  title: string | null
  since: string | null
  guest: boolean
}

export type HeldAccount = { account: string; by: MatchKind }

export const linkedIn = (
  systemId: string,
  links: readonly LinkedAccount[],
): ReadonlyMap<string, string | null> =>
  new Map(links.filter((link) => link.systemId === systemId).map((link) => [link.accountId, link.personId]))

const matchIn = (
  systemId: string,
  people: readonly MatchedPerson[],
  accounts: readonly ExternalAccount[],
  links: readonly LinkedAccount[],
) =>
  matchAccounts(people, accounts, {
    shortNames: personalAccountSystemIds.has(systemId),
    linked: linkedIn(systemId, links),
  })

const linkOf = (account: ExternalAccount, personId: string | null): LinkView => ({
  accountId: account.id,
  label: labelOf(account),
  personId,
})

const removedByLogin: ReadonlySet<string> = new Set<KnownSystemId>(['github'])

function outOfReachIn(
  systemId: string,
  name: string,
  held: readonly ExternalAccount[],
  how: ReadonlyMap<ExternalAccount, MatchKind>,
): string | null {
  if (personalAccountSystemIds.has(systemId)) return null
  if (removedByLogin.has(systemId))
    return held.length > 1
      ? `Esta pessoa tem mais de uma conta no ${name}: ${held.map(labelOf).join(', ')}. Confira e remova à mão.`
      : null
  const missed = held.filter((account) => how.get(account) === 'link').map(labelOf)
  if (missed.length === 0) return null
  return `Esta pessoa tem conta no ${name} que a Colmeia não remove sozinha: ${missed.join(', ')}. Remova à mão.`
}

export function unclaimedIn(name: string, strays: readonly ExternalAccount[]): string | null {
  const unclaimed = strays.filter((account) => account.onlyInExtraOrg).map(labelOf)
  if (unclaimed.length === 0) return null
  const shown = unclaimed.slice(0, 5).join(', ')
  const more = unclaimed.length > 5 ? ` e mais ${unclaimed.length - 5}` : ''
  return `O ${name} tem conta que a Colmeia não sabe de quem é: ${shown}${more}. Confira se é desta pessoa e remova à mão.`
}

const labelOf = (account: ExternalAccount) => account.emails[0] ?? account.login ?? account.name ?? account.id

const domainOf = (email: string) => email.toLowerCase().split('@')[1] ?? ''

const strayOf =
  (ownDomains: ReadonlySet<string>) =>
  (account: ExternalAccount): Stray => ({
    id: account.id,
    label: labelOf(account),
    name: account.name,
    kind: kindOf(account, ownDomains),
  })

const nameWordsOf = (value: string) =>
  value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean)

const looksLikePerson = (email: string, name: string | null) => {
  const local = nameWordsOf(email.split('@')[0] ?? '')
  const named = name ? nameWordsOf(name) : []
  return local.length >= 2 && named.length >= 2 && named[0] === local[0]
}

function kindOf(account: ExternalAccount, ownDomains: ReadonlySet<string>): StrayKind {
  const own = account.emails.filter((email) => ownDomains.has(domainOf(email)))
  if (own.length > 0) return own.some((email) => looksLikePerson(email, account.name)) ? 'company' : 'service'
  return account.emails.length > 0 ? 'outside' : 'service'
}

export class AccountReadings {
  private readonly readings = new Map<string, SystemReading>()
  private photoIndex: { source: ExternalAccount[]; byEmail: Map<string, string> } | undefined

  constructor(
    private readonly deps: {
      readers: readonly AccountReader[]
      company?: readonly ({ id: string } & SystemLabel)[]
      offReason?: (systemId: string, name: string) => string | null
      now?: () => Date
      log?: (message: string, error?: unknown) => void
    },
  ) {}

  private now() {
    return (this.deps.now ?? (() => new Date()))()
  }

  private labelOf(systemId: string): SystemLabel {
    if (isKnownSystem(systemId)) return readSystemLabels[systemId]
    const own = this.deps.company?.find((system) => system.id === systemId)
    return own ? { name: own.name, icon: own.icon } : { name: systemId, icon: null }
  }

  private offReason(systemId: string): string {
    const { name } = this.labelOf(systemId)
    return this.deps.offReason?.(systemId, name) ?? `A Colmeia não tem a credencial para ler ${name}.`
  }

  get configured(): string[] {
    return this.deps.readers.map((reader) => reader.systemId)
  }

  async refresh(): Promise<void> {
    await Promise.all(
      this.deps.readers.map(async (reader) => {
        const previous = this.readings.get(reader.systemId)
        try {
          const accounts = await reader.read()
          this.readings.set(reader.systemId, {
            systemId: reader.systemId,
            state: 'ok',
            readAt: this.now().toISOString(),
            failedAt: null,
            accounts,
          })
        } catch (error) {
          if (error instanceof ReadingUnavailable) {
            this.readings.set(reader.systemId, {
              systemId: reader.systemId,
              state: 'off',
              readAt: null,
              failedAt: null,
              accounts: null,
              reason: error.reason,
            })
            return
          }
          if (error instanceof PartialReading) {
            const at = this.now().toISOString()
            this.readings.set(reader.systemId, {
              systemId: reader.systemId,
              state: 'failed',
              readAt: at,
              failedAt: at,
              accounts: error.accounts,
              reason: error.reason,
              partial: true,
            })
            return
          }
          this.deps.log?.(`account reading of ${reader.systemId} failed`, error)
          this.readings.set(reader.systemId, {
            systemId: reader.systemId,
            state: 'failed',
            readAt: previous?.readAt ?? null,
            failedAt: this.now().toISOString(),
            accounts: previous?.accounts ?? null,
          })
        }
      }),
    )
  }

  photoUrlOf(email: string): string | null {
    const accounts = this.readings.get('google')?.accounts
    if (!accounts) return null
    if (this.photoIndex?.source !== accounts) {
      const byEmail = new Map<string, string>()
      for (const account of accounts) {
        if (!account.active || !account.photoUrl) continue
        for (const address of account.emails) byEmail.set(address.toLowerCase(), account.photoUrl)
      }
      this.photoIndex = { source: accounts, byEmail }
    }
    return this.photoIndex.byEmail.get(email.trim().toLowerCase()) ?? null
  }

  accountsOf(
    systemId: string,
    people: readonly MatchedPerson[],
    personId: string,
    links: readonly LinkedAccount[] = [],
  ): ExternalAccount[] {
    const accounts = this.readings.get(systemId)?.accounts
    if (!accounts) return []
    return matchIn(systemId, people, accounts, links).holders.get(personId) ?? []
  }

  doubtOf(
    systemId: string,
    people: readonly MatchedPerson[],
    personId: string,
    links: readonly LinkedAccount[] = [],
  ): string | null {
    const reading = this.readings.get(systemId)
    if (!reading?.accounts) return null
    if (reading.partial) return reading.reason ?? null
    const { holders, strays, how } = matchIn(systemId, people, reading.accounts, links)
    const { name } = this.labelOf(systemId)
    const held = holders.get(personId)
    return held ? outOfReachIn(systemId, name, held, how) : unclaimedIn(name, strays)
  }

  current(): SystemReading[] {
    return [...readSystemIds, ...(this.deps.company ?? []).map((system) => system.id)].map(
      (systemId) =>
        this.readings.get(systemId) ?? {
          systemId,
          state: 'off',
          readAt: null,
          failedAt: null,
          accounts: null,
          reason: this.configured.includes(systemId) ? null : this.offReason(systemId),
        },
    )
  }

  unregistered(
    people: readonly MatchedPerson[],
    links: readonly LinkedAccount[] = [],
  ): UnregisteredAccount[] {
    const straysOf = (systemId: string) =>
      matchIn(systemId, people, this.readings.get(systemId)?.accounts ?? [], links).strays
    const chat = new Map(
      straysOf('slack').flatMap((account) =>
        account.emails.map((email): [string, ExternalAccount] => [email.toLowerCase(), account]),
      ),
    )
    return straysOf('google')
      .flatMap((account): UnregisteredAccount[] => {
        const [email] = account.emails
        const member = account.emails.map((item) => chat.get(item.toLowerCase())).find(Boolean)
        if (!email || !member) return []
        return [
          {
            email: email.toLowerCase(),
            name: account.name ?? member.name,
            title: account.title ?? member.title ?? null,
            since: account.createdAt ?? null,
            guest: member.guest === true,
          },
        ]
      })
      .sort((a, b) => (a.name ?? a.email).localeCompare(b.name ?? b.email, 'pt-BR'))
  }

  view(people: readonly MatchedPerson[], links: readonly LinkedAccount[] = []): ReadSystemView[] {
    const ownDomains = new Set(people.map((person) => domainOf(person.workEmail)).filter(Boolean))
    return this.current().map((reading) => {
      const labels = this.labelOf(reading.systemId)
      const base = {
        id: reading.systemId,
        ...labels,
        state: reading.state,
        readAt: reading.readAt,
        reason: reading.reason ?? null,
        partial: reading.partial === true,
      }
      if (!reading.accounts)
        return {
          ...base,
          accounts: 0,
          holders: new Set<string>(),
          heldAs: new Map(),
          strays: [],
          unclaimed: 0,
          linked: [],
        }
      const { holders, strays, shared, how } = matchIn(reading.systemId, people, reading.accounts, links)
      return {
        ...base,
        accounts: reading.accounts.filter((account) => account.active).length,
        holders: new Set(holders.keys()),
        heldAs: new Map(
          [...holders].map(([personId, accounts]) => [
            personId,
            accounts.map((account) => ({ account: labelOf(account), by: how.get(account) ?? 'email' })),
          ]),
        ),
        strays: strays.map(strayOf(ownDomains)).sort((a, b) => a.label.localeCompare(b.label, 'pt-BR')),
        unclaimed: ownLoginSystemIds.has(reading.systemId)
          ? strays.filter((account) => !account.emails.some((email) => ownDomains.has(domainOf(email))))
              .length
          : 0,
        linked: [
          ...[...holders].flatMap(([personId, accounts]) =>
            accounts
              .filter((account) => how.get(account) === 'link')
              .map((account) => linkOf(account, personId)),
          ),
          ...shared.map((account) => linkOf(account, null)),
        ],
      }
    })
  }
}
