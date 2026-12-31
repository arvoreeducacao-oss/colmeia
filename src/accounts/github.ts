import { createSign } from 'node:crypto'
import { z } from 'zod'
import { type AccountReader, type ExternalAccount, PartialReading, readerError } from './types.js'

export const GITHUB_API = 'https://api.github.com'

export type GitHubReaderConfig = {
  org: string
  extraOrgs?: string[]
  auth: { kind: 'token'; token: string } | { kind: 'app'; appId: string; privateKey: string }
}

const QUERY = `query($org: String!, $after: String) {
  organization(login: $org) {
    membersWithRole(first: 100, after: $after) {
      pageInfo { hasNextPage endCursor }
      nodes { databaseId login name email organizationVerifiedDomainEmails(login: $org) }
    }
  }
}`

const pageSchema = z.object({
  data: z.object({
    organization: z.object({
      membersWithRole: z.object({
        pageInfo: z.object({ hasNextPage: z.boolean(), endCursor: z.string().nullable() }),
        nodes: z.array(
          z.object({
            databaseId: z.number().nullable(),
            login: z.string(),
            name: z.string().nullable(),
            email: z.string().nullable(),
            organizationVerifiedDomainEmails: z.array(z.string()).default([]),
          }),
        ),
      }),
    }),
  }),
})

export const githubHeaders = (token: string, scheme: 'Bearer' | 'token' = 'Bearer') => ({
  authorization: `${scheme} ${token}`,
  accept: 'application/vnd.github+json',
  'x-github-api-version': '2022-11-28',
  'user-agent': 'colmeia-access-reader',
})

export function appJwt(appId: string, privateKey: string, now: number): string {
  const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url')
  const issuedAt = Math.floor(now / 1000) - 60
  const unsigned = `${encode({ alg: 'RS256', typ: 'JWT' })}.${encode({ iat: issuedAt, exp: issuedAt + 540, iss: appId })}`
  return `${unsigned}.${createSign('RSA-SHA256').update(unsigned).sign(privateKey, 'base64url')}`
}

export async function installationToken(
  config: Extract<GitHubReaderConfig['auth'], { kind: 'app' }>,
  org: string,
  fetcher: typeof fetch,
  now: () => number,
  permissions: Record<string, 'read' | 'write'> = { members: 'read' },
): Promise<string> {
  const jwt = appJwt(config.appId, config.privateKey, now())
  const found = await fetcher(`${GITHUB_API}/orgs/${encodeURIComponent(org)}/installation`, {
    headers: githubHeaders(jwt),
    signal: AbortSignal.timeout(15_000),
  })
  if (!found.ok) throw readerError('github', 'installation', found.status)
  const { id } = z.object({ id: z.number() }).parse(await found.json())
  const created = await fetcher(`${GITHUB_API}/app/installations/${id}/access_tokens`, {
    method: 'POST',
    headers: githubHeaders(jwt),
    body: JSON.stringify({ permissions }),
    signal: AbortSignal.timeout(15_000),
  })
  if (!created.ok) throw readerError('github', 'access token', created.status)
  return z.object({ token: z.string() }).parse(await created.json()).token
}

export const githubOrgs = (config: GitHubReaderConfig) => [config.org, ...(config.extraOrgs ?? [])]

export const orgToken = async (
  config: GitHubReaderConfig,
  org: string,
  fetcher: typeof fetch,
  now: () => number,
  permissions?: Record<string, 'read' | 'write'>,
): Promise<string> =>
  config.auth.kind === 'token'
    ? config.auth.token
    : installationToken(config.auth, org, fetcher, now, permissions)

const notChecked = (orgs: readonly string[]) =>
  `Não deu para conferir ${orgs.join(' e ')} no GitHub. Confira se o app da Colmeia está instalado lá.`

export function createGitHubReader(
  config: GitHubReaderConfig,
  fetcher: typeof fetch = fetch,
  now: () => number = Date.now,
): AccountReader {
  const membersOf = async (org: string): Promise<ExternalAccount[]> => {
    const token = await orgToken(config, org, fetcher, now)
    const accounts: ExternalAccount[] = []
    let after: string | null = null
    do {
      const response = await fetcher(`${GITHUB_API}/graphql`, {
        method: 'POST',
        headers: { ...githubHeaders(token), 'content-type': 'application/json' },
        body: JSON.stringify({ query: QUERY, variables: { org, after } }),
        signal: AbortSignal.timeout(20_000),
      })
      if (!response.ok) throw readerError('github', 'members', response.status)
      const members = pageSchema.parse(await response.json()).data.organization.membersWithRole
      for (const member of members.nodes) {
        accounts.push({
          id: String(member.databaseId ?? member.login),
          emails: [...member.organizationVerifiedDomainEmails, ...(member.email ? [member.email] : [])],
          name: member.name,
          login: member.login,
          active: true,
        })
      }
      after = members.pageInfo.hasNextPage ? members.pageInfo.endCursor : null
    } while (after)
    return accounts
  }

  return {
    systemId: 'github',
    async read() {
      const accounts = new Map((await membersOf(config.org)).map((account) => [account.id, account]))
      const unread: string[] = []
      for (const org of config.extraOrgs ?? []) {
        try {
          for (const member of await membersOf(org)) {
            const known = accounts.get(member.id)
            accounts.set(
              member.id,
              known
                ? { ...known, emails: [...new Set([...known.emails, ...member.emails])] }
                : { ...member, onlyInExtraOrg: true },
            )
          }
        } catch (error) {
          console.error(
            `github members of ${org} not read`,
            error instanceof Error ? error.message : 'unknown',
          )
          unread.push(org)
        }
      }
      if (unread.length > 0) throw new PartialReading(notChecked(unread), [...accounts.values()])
      return [...accounts.values()]
    },
  }
}
