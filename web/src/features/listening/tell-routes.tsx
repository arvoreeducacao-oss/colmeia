import { type ReactNode, useEffect } from 'react'
import { usePhone } from '../../phone/use-phone.js'

function LeaveTo({ path }: { path: string }) {
  useEffect(() => window.location.replace(path), [path])
  return null
}

export function PhoneOrPublicPage({ path, children }: { path: string; children: ReactNode }) {
  return usePhone() ? children : <LeaveTo path={path} />
}
