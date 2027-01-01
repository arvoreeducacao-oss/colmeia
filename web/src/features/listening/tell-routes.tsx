import { Fragment, type ReactNode, useEffect, useState } from 'react'
import { flushSync } from 'react-dom'
import { useLocation, useNavigate } from 'react-router'
import { shownAddress } from '../../app/no-trace.js'
import { usePhone } from '../../phone/use-phone.js'

function LeaveTo({ path }: { path: string }) {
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

function Quiet({ children }: { children: ReactNode }) {
  const { pathname, search, mask } = useLocation()
  const navigate = useNavigate()
  const visit = useVisit()
  useEffect(() => {
    if (!mask) navigate(`${pathname}${search}`, { replace: true, mask: shownAddress })
  }, [mask, navigate, pathname, search])
  return mask ? <Fragment key={visit}>{children}</Fragment> : null
}

export function PhoneOrPublicPage({ path, children }: { path: string; children: ReactNode }) {
  return usePhone() ? <Quiet>{children}</Quiet> : <LeaveTo path={path} />
}
