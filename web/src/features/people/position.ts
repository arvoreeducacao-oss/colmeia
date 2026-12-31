import { useCallback } from 'react'
import { useResource } from '../../api/use-resource.js'
import { interpolate, todayIn } from '../../i18n/format.js'
import { useSession } from '../../session/session-context.js'
import { tenure } from './format.js'
import { loadPerson } from './load.js'
import { messages } from './messages.js'

export function usePosition(): string | undefined {
  const session = useSession()
  const load = useCallback((signal: AbortSignal) => loadPerson(session.person.id, session, signal), [session])
  const resource = useResource(load)
  if (resource.status !== 'ready') return undefined
  const { positionTitle, startDate } = resource.data.person
  const time = startDate
    ? interpolate(messages.myTeam.tenure, { tenure: tenure(startDate, todayIn()) })
    : undefined
  return [positionTitle, time].filter(Boolean).join(', ') || undefined
}
