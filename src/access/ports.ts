import type { Person, Position, Seniority, Team, TimelineEvent } from '../core/types.js'
import type { AccountLink, Grant } from './model.js'

export type AccessPeopleSource = {
  listPeople(): Promise<Person[]>
  listPositions(): Promise<Position[]>
}

export type PeopleRegistry = {
  listTeams(): Promise<Team[]>
  listSeniorities(): Promise<Seniority[]>
  upsertPerson(person: Person): Promise<Person>
}

export type NewTimelineEvent = Omit<TimelineEvent, 'id'> & { id?: string }

export type TimelineWriter = {
  appendEvent(event: NewTimelineEvent): Promise<TimelineEvent>
}

export type PersonChanges = {
  on(
    event: 'person.created' | 'person.updated' | 'person.offboarded',
    listener: (person: Person) => void,
  ): unknown
}

export type MatchedBy = 'link' | 'email' | 'alias' | 'name' | 'login'

export type ReadSystem = {
  id: string
  name: string
  icon: string | null
  state: 'off' | 'ok' | 'failed'
  readAt: string | null
  reason?: string | null
  partial?: boolean
  accounts: number
  holders: ReadonlySet<string>
  heldAs?: ReadonlyMap<string, { account: string; by: MatchedBy }[]>
  strays: { id: string; label: string; name: string | null; kind: 'company' | 'outside' | 'service' }[]
  unclaimed?: number
  linked?: { accountId: string; label: string; personId: string | null }[]
}

export type UnregisteredAccount = {
  email: string
  name: string | null
  title: string | null
  since: string | null
  guest: boolean
}

export type AccountReadingSource = {
  view(people: readonly Person[], links?: readonly AccountLink[]): ReadSystem[]
  unregistered?(people: readonly Person[], links?: readonly AccountLink[]): UnregisteredAccount[]
}

export type AccessExecutor = {
  systemId: string
  removesWholeAccount?: boolean
  findsAccount?: boolean
  grant?(
    person: Person,
    options: { groups?: string[] },
  ): Promise<{ outcome: 'created' | 'existing'; accountRef: string }>
  revoke(
    person: Person,
    grant: Grant,
    options?: { leaving?: boolean },
  ): Promise<{ outcome: 'removed' | 'absent' }>
}

export const DAILY_LIMIT = 'daily_limit_reached'

export class ExecutorFailure extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message)
  }
}
