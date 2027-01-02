import {
  activeNavItem,
  matchesPath,
  type Nav,
  type NavItem,
  type NavMode,
  type NavSlot,
  navItems,
} from '../shell/nav.js'
import { type BarIcon, barIcons, iconText } from '../ui/bar-icons.js'
import type { AppBarContent } from './app-bridge.js'
import { phoneMessages } from './messages.js'

export type DestinationId = keyof typeof phoneMessages.destinations

type Definition = {
  id: DestinationId
  icon: BarIcon
  iconOn: BarIcon
  slots: readonly NavSlot[]
  opensInside?: true
}

const teamSlots = [
  'my_team',
  'team_time_off',
  'team_leadership',
  'team_reviews',
  'team_development',
  'team_climate',
  'team_openings',
] as const satisfies readonly NavSlot[]

const definitions: readonly Definition[] = [
  { id: 'today', icon: barIcons.today, iconOn: barIcons.todayOn, slots: [] },
  {
    id: 'time_off',
    icon: barIcons.timeOff,
    iconOn: barIcons.timeOffOn,
    slots: ['my_time_off', 'time_clock'],
  },
  { id: 'office', icon: barIcons.office, iconOn: barIcons.officeOn, slots: ['my_office'] },
  { id: 'tracks', icon: barIcons.tracks, iconOn: barIcons.tracksOn, slots: ['my_tracks'] },
  { id: 'team', icon: barIcons.team, iconOn: barIcons.teamOn, slots: teamSlots, opensInside: true },
]

export type Destination = {
  id: DestinationId
  label: string
  title: string
  to: string
  icon: BarIcon
  iconOn: BarIcon
  items: NavItem[]
  opensInside: boolean
}

export const homeRoute = '/'
export const accountRoute = '/me'
const listeningRoute = '/listening'

export const ownItems = (nav: Nav): NavItem[] => [
  ...navItems(nav, 'me'),
  ...navItems(nav, 'people_ops').filter((item) => item.slot === 'listening'),
]

export function destinationsOf(nav: Nav, options: { trainingOnly?: boolean } = {}): Destination[] {
  const items = navItems(nav, 'me')
  const pick = (slots: readonly NavSlot[]) =>
    slots.flatMap((slot) => items.filter((item) => item.slot === slot))
  const leads = pick(teamSlots).length > 0
  return definitions.flatMap(({ id, icon, iconOn, slots, opensInside = false }) => {
    if (id === 'tracks' && leads) return []
    if (id === 'today' && options.trainingOnly) return []
    const own = pick(slots)
    const to = id === 'today' ? homeRoute : own[0]?.to
    if (!to) return []
    const label = phoneMessages.destinations[id]
    return [{ id, label, title: phoneMessages.titles[id], to, icon, iconOn, items: own, opensInside }]
  })
}

const accountGroups: readonly (readonly NavSlot[])[] = [
  ['my_data', 'my_journey'],
  ['my_reviews', 'my_development', 'my_tracks', 'my_conversations', 'my_feedback', 'payslips'],
  ['my_requests', 'my_referrals', 'my_policies'],
  ['my_listening', 'listening'],
  ['my_memory', 'my_slack'],
]

export function accountGroupsOf(nav: Nav, destinations: readonly Destination[]): NavItem[][] {
  const inBar = new Set(destinations.flatMap((destination) => destination.items.map((item) => item.slot)))
  const items = ownItems(nav).filter((item) => !inBar.has(item.slot))
  const placed = new Set(accountGroups.flat())
  const groups = accountGroups.map((slots) =>
    slots.flatMap((slot) => items.filter((item) => item.slot === slot)),
  )
  const others = items.filter((item) => !placed.has(item.slot))
  return [...groups, others].filter((group) => group.length > 0)
}

export type Place =
  | { kind: 'today' }
  | { kind: 'root'; destination: Destination; item: NavItem }
  | { kind: 'inner'; item?: NavItem; parent: string }

type Address = { pathname: string; search: string }

const opened = (item: NavItem, search: string) => {
  const params = new URLSearchParams(search)
  return [item.opens ?? []].flat().some((name) => params.has(name))
}

export function placeAt(
  nav: Nav,
  destinations: readonly Destination[],
  { pathname, search }: Address,
): Place {
  if (pathname === homeRoute) return { kind: 'today' }
  if (pathname === accountRoute) return { kind: 'inner', parent: homeRoute }
  const items = ownItems(nav)
  const here = items.find((item) => item.to === pathname)
  if (here && opened(here, search)) return { kind: 'inner', parent: here.to }
  const destination = here && destinations.find((candidate) => candidate.items.includes(here))
  if (here && destination && !(destination.opensInside && here.to !== destination.to))
    return { kind: 'root', destination, item: here }
  if (here) return { kind: 'inner', item: here, parent: destination?.to ?? accountRoute }
  const above = items
    .filter((item) => matchesPath(item.to, pathname))
    .toSorted((left, right) => right.to.length - left.to.length)[0]
  if (above && opened(above, search)) return { kind: 'inner', parent: pathname }
  return { kind: 'inner', parent: above?.to ?? homeRoute }
}

export function phoneMode(nav: Nav, pathname: string, chosen: NavMode): NavMode {
  if (pathname === homeRoute || pathname === accountRoute) return 'me'
  if (matchesPath(listeningRoute, pathname)) return 'me'
  return activeNavItem(nav, pathname)?.mode ?? (matchesPath(accountRoute, pathname) ? 'me' : chosen)
}

export const askId = 'ask'

export function barContent(
  destinations: readonly Destination[],
  active: DestinationId,
  waiting: number,
): AppBarContent {
  return {
    items: destinations.map(({ id, label, icon, iconOn }) => ({
      id,
      label,
      icon: iconText(icon),
      iconOn: iconText(iconOn),
      ...(id === 'today' && waiting > 0 ? { badge: waiting } : {}),
    })),
    active,
    action: { id: askId, label: phoneMessages.ask.label, icon: iconText(barIcons.ask) },
  }
}
