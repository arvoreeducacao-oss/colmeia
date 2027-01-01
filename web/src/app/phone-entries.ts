import type { Icon } from '@phosphor-icons/react'
import type { ReactNode } from 'react'
import type { Resource } from '../api/use-resource.js'
import type { Session } from '../session/session.js'
import type { Status } from '../ui/status-dot.js'

export type TodaySection = 'decide' | 'own' | 'to_see' | 'agenda' | 'arrival' | 'office' | 'people_ops'

export type TodayLead =
  | { topic: string; tone?: Status; title: string; text: string; action: string }
  | { topic: string; body: ReactNode }

export type TodayItem = {
  id: string
  title: string
  detail: string
  to?: string
  section?: TodaySection
  covers?: readonly string[]
  first?: boolean
  due?: string | null
  warn?: boolean
  icon?: ReactNode
  person?: { id: string; name: string }
  at?: { label: string; quiet?: boolean }
  action?: string
  lead?: TodayLead
}

export type TodayGreeting = { text: string; strong: string }

export type TodayRead =
  | { status: 'loading' }
  | { status: 'ready'; items: readonly TodayItem[]; greeting?: TodayGreeting | null }
  | { status: 'error'; retry?: () => void }

export type TodayEntry = {
  id: string
  section: TodaySection
  order: number
  visible?: (session: Session) => boolean
  useItems: () => TodayRead
}

export type AskTarget = { to: string; detail?: string } | { href: string; detail?: string }

export type AskEntry = {
  id: string
  order: number
  icon: Icon
  label: string
  visible?: (session: Session) => boolean
  useTarget: () => AskTarget | 'loading' | null
}

export function readItems<T>(resource: Resource<T>, toItems: (data: T) => readonly TodayItem[]): TodayRead {
  if (resource.status === 'ready') return { status: 'ready', items: toItems(resource.data) }
  if (resource.status === 'error') return { status: 'error', retry: resource.retry }
  return { status: 'loading' }
}
