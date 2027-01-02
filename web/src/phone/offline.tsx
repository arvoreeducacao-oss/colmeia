import { useEffect, useLayoutEffect, useRef } from 'react'
import { lastLoadedAt, useOffline } from '../api/network.js'
import { announceChange } from '../api/use-resource.js'
import { interpolate } from '../i18n/format.js'
import { WifiSlashIcon } from '../ui/icons.js'
import { phoneMessages } from './messages.js'

const clock = new Intl.DateTimeFormat('pt-BR', { hour: 'numeric', minute: '2-digit' })

export function offlineLine(loadedAt: number | null, format = clock): string {
  const { band, bandAt } = phoneMessages.offline
  return loadedAt === null ? band : interpolate(bandAt, { time: format.format(loadedAt) })
}

export function useBackOnline(run: () => void): boolean {
  const offline = useOffline()
  const waited = useRef(offline)
  useEffect(() => {
    if (offline) waited.current = true
    else if (waited.current) {
      waited.current = false
      run()
    }
  }, [offline, run])
  return offline
}

export function OfflineBand() {
  const offline = useBackOnline(announceChange)
  useLayoutEffect(() => {
    if (!offline) return
    const root = document.documentElement
    root.dataset.offline = ''
    return () => {
      delete root.dataset.offline
    }
  }, [offline])
  return (
    <div className="phn-offline" role="status">
      {offline ? (
        <p>
          <WifiSlashIcon weight="bold" aria-hidden="true" />
          {offlineLine(lastLoadedAt())}
        </p>
      ) : null}
    </div>
  )
}
