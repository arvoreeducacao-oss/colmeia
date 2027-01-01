import { Fragment, type ReactNode, useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { useLocation } from 'react-router'
import { usePhone } from '../../phone/use-phone.js'

export function LeaveTo({ path }: { path: string }) {
  useEffect(() => window.location.replace(path), [path])
  return null
}

function useVisit(): number {
  const [visit, setVisit] = useState(0)
  useEffect(() => {
    const forget = () => flushSync(() => setVisit((current) => current + 1))
    window.addEventListener('pagehide', forget)
    return () => window.removeEventListener('pagehide', forget)
  }, [])
  return visit
}

export function useForgetInBackground(holds: boolean, forget: () => void): void {
  const latest = useRef(forget)
  latest.current = forget
  useEffect(() => {
    if (!holds) return
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') flushSync(() => latest.current())
    }
    document.addEventListener('visibilitychange', onVisibility)
    return () => document.removeEventListener('visibilitychange', onVisibility)
  }, [holds])
}

function Quiet({ children }: { children: ReactNode }) {
  return <Fragment key={useVisit()}>{children}</Fragment>
}

export function PhoneOrPublicPage({ path, children }: { path: string; children: ReactNode }) {
  const phone = usePhone()
  const { mask } = useLocation()
  return phone && mask ? <Quiet>{children}</Quiet> : <LeaveTo path={path} />
}
