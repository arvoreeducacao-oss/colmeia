import { useCallback } from 'react'
import { useResource } from '../../api/use-resource.js'
import { useSession } from '../../session/session-context.js'
import { loadPerson } from './load.js'

export function useOwnLeader(): string | undefined {
  const session = useSession()
  const load = useCallback((signal: AbortSignal) => loadPerson(session.person.id, session, signal), [session])
  const resource = useResource(load)
  return resource.status === 'ready' ? resource.data.leader?.name : undefined
}
