import { z } from 'zod'
import {
  GITHUB_API,
  type GitHubReaderConfig,
  githubHeaders,
  githubOrgs,
  installationToken,
} from '../accounts/github.js'
import { getJson } from '../accounts/http.js'
import type { InternalUsersConfig } from '../accounts/internal-users.js'
import type { WorkItem } from './model.js'

export type WorkPerson = { id: string; workEmail: string }

export type WorkReader = {
  source: WorkItem['source']
  available(): Promise<boolean>
  workOf(person: WorkPerson, from: string, to: string): Promise<WorkItem[]>
}

const WORK_PERMISSIONS = { members: 'read', pull_requests: 'read', contents: 'read' } as const
const TOKEN_MS = 50 * 60 * 1000
const REFUSED_MS = 10 * 60 * 1000
const PAGE = 50

const searchSchema = z.object({
  items: z.array(
    z.object({
      title: z.string(),
      html_url: z.string(),
      repository_url: z.string(),
      closed_at: z.string().nullable(),
      updated_at: z.string(),
      pull_request: z.object({ merged_at: z.string().nullable().optional() }).optional(),
    }),
  ),
})

const repoOf = (url: string) => url.split('/').pop() ?? ''

export function createGitHubWorkReader(deps: {
  config: GitHubReaderConfig
  loginOf(person: WorkPerson): Promise<string | null>
  fetcher?: typeof fetch
  now?: () => number
}): WorkReader {
  const fetcher = deps.fetcher ?? fetch
  const now = deps.now ?? Date.now
  const cached = new Map<string, { token: string; until: number }>()
  const refusedUntil = new Map<string, number>()

  const token = async (org: string): Promise<string | null> => {
    const auth = deps.config.auth
    if (auth.kind === 'token') return auth.token
    const known = cached.get(org)
    if (known && known.until > now()) return known.token
    if ((refusedUntil.get(org) ?? 0) > now()) return null
    try {
      const fresh = await installationToken(auth, org, fetcher, now, { ...WORK_PERMISSIONS })
      cached.set(org, { token: fresh, until: now() + TOKEN_MS })
      return fresh
    } catch (error) {
      const status = (error as { status?: number }).status
      if (status === 422 || status === 403 || (status === 404 && org !== deps.config.org)) {
        refusedUntil.set(org, now() + REFUSED_MS)
        if (org !== deps.config.org) console.error(`github work of ${org} not read, status ${status}`)
        return null
      }
      throw error
    }
  }

  const search = async (bearer: string, query: string) => {
    const url = `${GITHUB_API}/search/issues?${new URLSearchParams({ q: query, per_page: String(PAGE), sort: 'updated' })}`
    const { data } = await getJson({
      system: 'github',
      step: 'work search',
      url,
      headers: githubHeaders(bearer),
      schema: searchSchema,
      fetcher,
    })
    return data.items
  }

  return {
    source: 'github',
    async available() {
      return (await token(deps.config.org)) !== null
    },
    async workOf(person, from, to) {
      const primary = await token(deps.config.org)
      if (!primary) return []
      const login = await deps.loginOf(person)
      if (!login || !/^[A-Za-z0-9-]{1,39}$/.test(login)) return []
      const found = await Promise.all(
        githubOrgs(deps.config).map(async (name) => {
          const bearer = name === deps.config.org ? primary : await token(name)
          if (!bearer) return { authored: [], reviewed: [] }
          const org = `org:${name}`
          const [authored, reviewed] = await Promise.all([
            search(bearer, `${org} is:pr author:${login} is:merged merged:${from}..${to}`),
            search(bearer, `${org} is:pr reviewed-by:${login} -author:${login} updated:${from}..${to}`),
          ])
          return { authored, reviewed }
        }),
      )
      const authored = found.flatMap((one) => one.authored)
      const reviewed = found.flatMap((one) => one.reviewed)
      return [
        ...authored.map(
          (item): WorkItem => ({
            source: 'github',
            kind: 'pull_request',
            at: (item.pull_request?.merged_at ?? item.closed_at ?? item.updated_at).slice(0, 10),
            title: item.title.slice(0, 200),
            place: repoOf(item.repository_url),
            url: item.html_url,
          }),
        ),
        ...reviewed.map(
          (item): WorkItem => ({
            source: 'github',
            kind: 'review',
            at: item.updated_at.slice(0, 10),
            title: item.title.slice(0, 200),
            place: repoOf(item.repository_url),
            url: item.html_url,
          }),
        ),
      ]
    },
  }
}

const propolisSchema = z.object({
  tasks: z.array(
    z.object({
      title: z.string(),
      initiative: z.string(),
      doneAt: z.string(),
      pullRequestUrl: z.string().nullable(),
    }),
  ),
  requests: z.array(
    z.object({ board: z.string(), number: z.number(), title: z.string(), closedAt: z.string() }),
  ),
})

export function createPropolisWorkReader(
  config: InternalUsersConfig,
  fetcher: typeof fetch = fetch,
): WorkReader {
  return {
    source: 'propolis',
    async available() {
      return true
    },
    async workOf(person, from, to) {
      const query = new URLSearchParams({ email: person.workEmail, from, to })
      const { data } = await getJson({
        system: 'propolis',
        step: 'work',
        url: `${config.baseUrl}/internal/colmeia/work?${query}`,
        headers: { ...config.accessHeaders, 'x-api-key': config.apiKey },
        schema: propolisSchema,
        fetcher,
      })
      return [
        ...data.tasks.map(
          (task): WorkItem => ({
            source: 'propolis',
            kind: 'task',
            at: task.doneAt.slice(0, 10),
            title: task.title.slice(0, 200),
            place: task.initiative.slice(0, 120),
            url: task.pullRequestUrl,
          }),
        ),
        ...data.requests.map(
          (request): WorkItem => ({
            source: 'propolis',
            kind: 'request',
            at: request.closedAt.slice(0, 10),
            title: request.title.slice(0, 200),
            place: `${request.board} #${request.number}`.slice(0, 120),
            url: null,
          }),
        ),
      ]
    },
  }
}
