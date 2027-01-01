import type { ReactNode } from 'react'
import { Navigate } from 'react-router'
import { usePhone } from './use-phone.js'

export function PhoneOnly({ to, children }: { to: string; children: ReactNode }) {
  return usePhone() ? children : <Navigate replace to={to} />
}
