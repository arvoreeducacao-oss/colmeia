import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react'
import { useLocation } from 'react-router'
import { announceChange } from '../api/use-resource.js'
import type { Feature } from '../app/feature.js'
import type { TodayEntry, TodayRead, TodaySection } from '../app/phone-entries.js'
import { todayIn } from '../i18n/format.js'
import type { Session } from '../session/session.js'
import { useSession } from '../session/session-context.js'
import { homeRoute } from './destinations.js'
import { TodayContext } from './frame.js'
import { arrangeToday, type SectionRead } from './today.js'

const sectionOrder: readonly TodaySection[] = [
  'decide',
  'own',
  'to_see',
  'agenda',
  'arrival',
  'office',
  'people_ops',
]

export function todayEntriesOf(features: readonly Feature[], session: Session): TodayEntry[] {
  if (session.trainingOnly) return []
  return features
    .flatMap((feature) => feature.today ?? [])
    .filter((entry) => entry.visible?.(session) ?? true)
    .toSorted(
      (left, right) =>
        sectionOrder.indexOf(left.section) - sectionOrder.indexOf(right.section) || left.order - right.order,
    )
}

type Arrive = (reads: readonly SectionRead[]) => ReactNode

function Collect({
  entries,
  reads,
  arrive,
}: {
  entries: readonly TodayEntry[]
  reads: readonly SectionRead[]
  arrive: Arrive
}) {
  const [entry, ...rest] = entries
  if (!entry) return arrive(reads)
  return <ReadEntry key={entry.id} entry={entry} rest={rest} reads={reads} arrive={arrive} />
}

function keepLast(last: TodayRead | null, read: TodayRead): TodayRead {
  return read.status === 'error' && last ? last : read
}

function ReadEntry({
  entry,
  rest,
  reads,
  arrive,
}: {
  entry: TodayEntry
  rest: readonly TodayEntry[]
  reads: readonly SectionRead[]
  arrive: Arrive
}) {
  const read = entry.useItems()
  const last = useRef<TodayRead | null>(null)
  const shown = keepLast(last.current, read)
  useEffect(() => {
    if (read.status === 'ready') last.current = read
  }, [read])
  return (
    <Collect entries={rest} reads={[...reads, { section: entry.section, read: shown }]} arrive={arrive} />
  )
}

const patienceMs = 4_000
const freshMs = 3_000

function useRefresh() {
  const { pathname } = useLocation()
  const last = useRef(Date.now())
  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState !== 'visible' || Date.now() - last.current < freshMs) return
      last.current = Date.now()
      announceChange()
    }
    if (pathname === homeRoute) refresh()
    document.addEventListener('visibilitychange', refresh)
    return () => document.removeEventListener('visibilitychange', refresh)
  }, [pathname])
}

export function TodayProvider({ features, children }: { features: readonly Feature[]; children: ReactNode }) {
  const session = useSession()
  const entries = useMemo(() => todayEntriesOf(features, session), [features, session])
  const [patient, setPatient] = useState(true)
  useEffect(() => {
    const timer = setTimeout(() => setPatient(false), patienceMs)
    return () => clearTimeout(timer)
  }, [])
  useRefresh()
  return (
    <Collect
      entries={entries}
      reads={[]}
      arrive={(reads) => (
        <TodayContext.Provider value={arrangeToday(reads, todayIn(), patient)}>
          {children}
        </TodayContext.Provider>
      )}
    />
  )
}
