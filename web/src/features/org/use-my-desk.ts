import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { OfficeMap } from '../../../../src/org/office.js'
import { useSession } from '../../session/session-context.js'
import { loadOfficeMap } from './load-office-map.js'
import {
  changeDesk,
  type MyDeskNotice,
  type MyDeskOutcome,
  type OfficeViewer,
  officeViewer,
} from './my-desk.js'
import { saveMyDesk } from './my-desk-api.js'

export type MyDesk = {
  map: OfficeMap
  pending: { deskId: string | null } | null
  notice: MyDeskNotice | null
  choose: (deskId: string | null) => void
  dismiss: () => void
}

export type MyDeskDeps = {
  save?: (deskId: string | null) => Promise<MyDeskOutcome>
  load?: (signal: AbortSignal) => Promise<OfficeMap>
  tell?: (notice: MyDeskNotice) => void
}

export function useMyDesk(
  initial: OfficeMap,
  viewer: OfficeViewer | undefined,
  { save = saveMyDesk, load = loadOfficeMap, tell }: MyDeskDeps = {},
): MyDesk {
  const [map, setMap] = useState(initial)
  const [pending, setPending] = useState<{ deskId: string | null } | null>(null)
  const [notice, setNotice] = useState<MyDeskNotice | null>(null)
  const confirmed = useRef(initial)
  const busy = useRef(false)
  const alive = useRef(true)

  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
    }
  }, [])

  useEffect(() => {
    if (busy.current) return
    confirmed.current = initial
    setMap(initial)
  }, [initial])

  const choose = useCallback(
    (deskId: string | null) => {
      if (!viewer?.present || busy.current) return
      busy.current = true
      setPending({ deskId })
      setNotice(null)
      void changeDesk({
        before: confirmed.current,
        viewer: viewer.person,
        deskId,
        save,
        load,
        show: setMap,
      }).then((result) => {
        busy.current = false
        confirmed.current = result.map
        tell?.(result.notice)
        if (!alive.current) return
        setMap(result.map)
        if (!tell) setNotice(result.notice)
        setPending(null)
      })
    },
    [viewer, save, load, tell],
  )

  const dismiss = useCallback(() => setNotice(null), [])

  return { map, pending, notice, choose, dismiss }
}

const utcToday = () => new Date().toISOString().slice(0, 10)

export function useOfficeViewer(): OfficeViewer {
  const session = useSession()
  return useMemo(() => officeViewer(session, utcToday()), [session])
}
