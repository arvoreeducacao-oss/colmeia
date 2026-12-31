import { keepsAccessOf } from '../access/model.js'
import { type AccessExecutor, ExecutorFailure } from '../access/ports.js'
import type { Person } from '../core/types.js'
import { matchAccounts } from './match.js'
import { linkedIn, readSystemLabels, unclaimedIn } from './readings.js'
import {
  type AccountReader,
  type ExternalAccount,
  isKnownSystem,
  type LinkedAccount,
  PartialReading,
} from './types.js'

export type RevokerPeople = { listPeople(): Promise<Person[]> }

export type AccountLinks = () => Promise<readonly LinkedAccount[]>

export type RemoveOutcome = 'removed' | 'absent'

export type AccountRemover = {
  reader: AccountReader
  remove(account: ExternalAccount): Promise<RemoveOutcome>
}

export const systemName = (systemId: string) =>
  isKnownSystem(systemId) ? readSystemLabels[systemId].name : systemId

export function createAccountRevoker(
  remover: AccountRemover,
  people: RevokerPeople,
  links: AccountLinks = async () => [],
): AccessExecutor {
  const systemId = remover.reader.systemId
  const name = systemName(systemId)
  return {
    systemId,
    removesWholeAccount: true,
    async revoke(person, _grant, options) {
      let accounts: ExternalAccount[]
      let doubt: string | null = null
      try {
        accounts = await remover.reader.read()
      } catch (error) {
        if (!(error instanceof PartialReading))
          throw new ExecutorFailure('lookup_failed', `Não deu para ler as contas do ${name}.`)
        accounts = error.accounts
        doubt = error.reason
      }
      const everyone = await people.listPeople()
      const latest = everyone.find((item) => item.id === person.id)
      if (!options?.leaving && keepsAccessOf(latest ?? person))
        throw new ExecutorFailure(
          'still_here',
          'Esta pessoa continua na empresa, então a Colmeia não remove a conta dela.',
        )
      const leaver = latest ?? person
      const known = latest ? everyone : [...everyone, person]
      const workEmail = leaver.workEmail.toLowerCase()
      const otherEmails = new Set(
        known.filter((item) => item.id !== leaver.id).map((item) => item.workEmail.toLowerCase()),
      )
      const emailsOf = (account: ExternalAccount) => account.emails.map((email) => email.toLowerCase())
      const linked = linkedIn(systemId, await links())
      const { holders, strays, how } = matchAccounts(known, accounts, { linked })
      const held = holders.get(leaver.id) ?? []
      const sure = held.filter((account) => how.get(account) === 'link' || emailsOf(account)[0] === workEmail)
      const unlinked = accounts.filter((account) => how.get(account) !== 'link')
      const alike =
        matchAccounts([leaver], unlinked, { namesOverOwnEmails: true }).holders.get(leaver.id) ?? []
      const doubtful = alike.some(
        (account) =>
          !sure.includes(account) &&
          (emailsOf(account).includes(workEmail) ||
            !emailsOf(account).some((email) => otherEmails.has(email))),
      )
      if (held.length === 0) doubt ??= unclaimedIn(name, strays)
      let removed = false
      let failure: unknown
      for (const account of sure) {
        try {
          if ((await remover.remove(account)) === 'removed') removed = true
        } catch (error) {
          failure ??= error
        }
      }
      if (failure) throw failure
      if (doubtful)
        throw new ExecutorFailure(
          'check_by_hand',
          `Uma conta de ${name} pode ser desta pessoa ou de outra com o mesmo nome. Confira e remova à mão.`,
        )
      if (doubt) throw new ExecutorFailure('check_by_hand', doubt)
      return { outcome: removed ? 'removed' : 'absent' }
    },
  }
}

export async function sendRemoval(
  systemId: string,
  fetcher: typeof fetch,
  url: string,
  init: RequestInit,
): Promise<RemoveOutcome> {
  const name = systemName(systemId)
  let response: Response
  try {
    response = await fetcher(url, {
      ...init,
      redirect: 'manual',
      signal: AbortSignal.timeout(20_000),
    })
  } catch {
    throw new ExecutorFailure('system_unreachable', `Não deu para falar com o ${name}.`)
  }
  if (response.status === 404) return 'absent'
  if (response.ok) return 'removed'
  if (response.status === 401 || response.status === 403)
    throw new ExecutorFailure('key_refused', `O ${name} recusou a permissão de escrita da Colmeia.`)
  throw new ExecutorFailure('remove_failed', `O ${name} respondeu com erro (${response.status}).`)
}
