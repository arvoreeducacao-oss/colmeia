import type { Icon } from '@phosphor-icons/react'
import type { Feature, NavEntry } from '../app/feature.js'
import { hasPeopleOpsAccess, type Session } from '../session/session.js'
import {
  AppsIcon,
  ChatsIcon,
  InboxIcon,
  OfficeIcon,
  SettingsIcon,
  TeamIcon,
  TimeOffIcon,
  TracksIcon,
} from '../ui/bar-icons.js'
import {
  BriefcaseIcon,
  ChartLineUpIcon,
  ChatCircleTextIcon,
  ClockIcon,
  DoorOpenIcon,
  EarIcon,
  ExamIcon,
  GraphIcon,
  HandCoinsIcon,
  HandshakeIcon,
  HourglassMediumIcon,
  IdentificationCardIcon,
  KeyIcon,
  LinkIcon,
  MegaphoneIcon,
  NotebookIcon,
  PlantIcon,
  ReceiptIcon,
  ScrollIcon,
  SignOutIcon,
  TargetIcon,
  ThermometerIcon,
  TrendUpIcon,
  UserPlusIcon,
} from '../ui/icons.js'
import { messages } from './messages.js'

export type NavMode = 'people_ops' | 'me'
export type NavGroupId = 'inbox' | 'journey' | 'base' | 'my_team' | 'me' | 'account' | 'footer'

const bundleIcons = {
  hiring: BriefcaseIcon,
  comings_and_goings: DoorOpenIcon,
  time: ClockIcon,
  growth: PlantIcon,
  climate_and_leaders: ThermometerIcon,
  company: TeamIcon,
  access_and_systems: KeyIcon,
  team_people: TeamIcon,
  team_growth: TargetIcon,
  my_time: ClockIcon,
  my_talks: ChatCircleTextIcon,
  my_growth: PlantIcon,
} as const satisfies Record<string, Icon>

export type NavBundleId = keyof typeof bundleIcons

type SlotDefinition = { group: NavGroupId; icon: Icon; bundle?: NavBundleId }

const slotDefinitions = {
  decide: { group: 'inbox', icon: InboxIcon },
  conversations: { group: 'inbox', icon: ChatCircleTextIcon },
  indicators: { group: 'inbox', icon: ChartLineUpIcon },
  openings: { group: 'journey', icon: BriefcaseIcon, bundle: 'hiring' },
  assessments: { group: 'journey', icon: ExamIcon, bundle: 'hiring' },
  employer_brand: { group: 'journey', icon: MegaphoneIcon, bundle: 'hiring' },
  admissions: { group: 'journey', icon: DoorOpenIcon, bundle: 'comings_and_goings' },
  probation: { group: 'journey', icon: HourglassMediumIcon, bundle: 'comings_and_goings' },
  offboardings: { group: 'journey', icon: SignOutIcon, bundle: 'comings_and_goings' },
  company_time_clock: { group: 'journey', icon: ClockIcon, bundle: 'time' },
  time_off: { group: 'journey', icon: TimeOffIcon, bundle: 'time' },
  performance: { group: 'journey', icon: TargetIcon, bundle: 'growth' },
  development: { group: 'journey', icon: PlantIcon, bundle: 'growth' },
  tracks: { group: 'journey', icon: TracksIcon, bundle: 'growth' },
  positions: { group: 'journey', icon: TrendUpIcon, bundle: 'growth' },
  climate: { group: 'journey', icon: ThermometerIcon, bundle: 'climate_and_leaders' },
  leadership: { group: 'journey', icon: ChatsIcon, bundle: 'climate_and_leaders' },
  listening: { group: 'journey', icon: EarIcon },
  people: { group: 'base', icon: TeamIcon, bundle: 'company' },
  org_chart: { group: 'base', icon: GraphIcon, bundle: 'company' },
  office: { group: 'base', icon: OfficeIcon, bundle: 'company' },
  access: { group: 'base', icon: KeyIcon, bundle: 'access_and_systems' },
  access_systems: { group: 'base', icon: AppsIcon, bundle: 'access_and_systems' },
  policies: { group: 'base', icon: ScrollIcon },
  settings: { group: 'footer', icon: SettingsIcon },
  my_team: { group: 'my_team', icon: TeamIcon, bundle: 'team_people' },
  team_time_off: { group: 'my_team', icon: TimeOffIcon, bundle: 'team_people' },
  team_climate: { group: 'my_team', icon: ThermometerIcon, bundle: 'team_people' },
  team_leadership: { group: 'my_team', icon: ChatsIcon },
  team_reviews: { group: 'my_team', icon: TargetIcon, bundle: 'team_growth' },
  team_development: { group: 'my_team', icon: PlantIcon, bundle: 'team_growth' },
  team_openings: { group: 'my_team', icon: BriefcaseIcon },
  my_journey: { group: 'me', icon: HandshakeIcon },
  time_clock: { group: 'me', icon: ClockIcon, bundle: 'my_time' },
  my_time_off: { group: 'me', icon: TimeOffIcon, bundle: 'my_time' },
  my_office: { group: 'me', icon: OfficeIcon },
  my_conversations: { group: 'me', icon: ChatsIcon, bundle: 'my_talks' },
  my_feedback: { group: 'me', icon: ChatCircleTextIcon, bundle: 'my_talks' },
  my_reviews: { group: 'me', icon: TargetIcon, bundle: 'my_growth' },
  my_development: { group: 'me', icon: PlantIcon, bundle: 'my_growth' },
  my_tracks: { group: 'me', icon: TracksIcon, bundle: 'my_growth' },
  my_requests: { group: 'me', icon: HandCoinsIcon },
  payslips: { group: 'me', icon: ReceiptIcon },
  my_referrals: { group: 'me', icon: UserPlusIcon },
  my_policies: { group: 'me', icon: ScrollIcon },
  my_listening: { group: 'me', icon: EarIcon },
  my_data: { group: 'account', icon: IdentificationCardIcon },
  my_memory: { group: 'account', icon: NotebookIcon },
  my_slack: { group: 'account', icon: LinkIcon },
} as const satisfies Record<string, SlotDefinition>

export type NavSlot = keyof typeof slotDefinitions

const slotOrder = Object.keys(slotDefinitions) as NavSlot[]

const groupOrder: Record<NavMode, NavGroupId[]> = {
  people_ops: ['inbox', 'journey', 'base', 'footer'],
  me: ['my_team', 'me', 'account'],
}

export function modeOfGroup(group: NavGroupId): NavMode {
  return group === 'me' || group === 'my_team' || group === 'account' ? 'me' : 'people_ops'
}

export type NavItem = NavEntry & {
  label: string
  icon: Icon
  group: NavGroupId
  mode: NavMode
  bundle?: NavBundleId
}
export type NavGroup = { id: NavGroupId; label: string | null; items: NavItem[] }
export type Nav = Record<NavMode, NavGroup[]>

export function availableModes(session: Session): NavMode[] {
  return hasPeopleOpsAccess(session) ? ['people_ops', 'me'] : ['me']
}

export function buildNav(features: readonly Feature[], session: Session): Nav {
  const modes = availableModes(session)
  const bySlot = new Map<NavSlot, NavEntry>()
  for (const feature of features) {
    for (const entry of feature.nav ?? []) {
      if (bySlot.has(entry.slot)) throw new Error(`nav slot ${entry.slot} is registered twice`)
      bySlot.set(entry.slot, entry)
    }
  }
  const items: NavItem[] = slotOrder.flatMap((slot) => {
    const entry = bySlot.get(slot)
    if (!entry) return []
    const { group, icon, bundle }: SlotDefinition = slotDefinitions[slot]
    const mode = modeOfGroup(group)
    if (!modes.includes(mode)) return []
    if (entry.visible && !entry.visible(session)) return []
    return [{ ...entry, label: messages.nav.slots[slot], icon, group, mode, bundle }]
  })
  const nav: Nav = { people_ops: [], me: [] }
  for (const mode of modes) {
    const groups = groupOrder[mode]
      .map((group) => ({ id: group, items: items.filter((item) => item.group === group) }))
      .filter((group) => group.items.length > 0)
    const withTeam = groups.some((group) => group.id === 'my_team')
    nav[mode] = groups.map((group) => ({
      ...group,
      label: group.id === 'me' && withTeam ? messages.nav.meWithTeam : messages.nav.groups[group.id],
    }))
  }
  return nav
}

export function navItems(nav: Nav, mode?: NavMode): NavItem[] {
  const modes: NavMode[] = mode ? [mode] : ['people_ops', 'me']
  return modes.flatMap((current) => nav[current].flatMap((group) => group.items))
}

export function accountItems(nav: Nav): NavItem[] {
  return nav.me.flatMap((group) => (group.id === 'account' ? group.items : []))
}

export type MenuEntry = { id: string; label: string; icon: Icon; to: string; items: NavItem[] }

export function menuEntries(items: readonly NavItem[]): MenuEntry[] {
  const entries: MenuEntry[] = []
  for (const item of items) {
    const { bundle } = item
    const mates = bundle ? items.filter((other) => other.bundle === bundle) : []
    if (!bundle || mates.length < 2) {
      entries.push({ id: item.slot, label: item.label, icon: item.icon, to: item.to, items: [item] })
    } else if (mates[0] === item) {
      entries.push({
        id: bundle,
        label: messages.nav.bundles[bundle],
        icon: bundleIcons[bundle],
        to: item.to,
        items: mates,
      })
    }
  }
  return entries
}

const tabLabels: Partial<Record<NavSlot, string>> = messages.nav.tabs

export const tabLabel = (item: NavItem): string => tabLabels[item.slot] ?? item.label

export function pageTabs(nav: Nav, pathname: string): MenuEntry | undefined {
  const item = navItems(nav).find((candidate) => candidate.to === pathname)
  if (!item?.bundle) return undefined
  const entry = menuEntries(navItems(nav, item.mode)).find((candidate) => candidate.items.includes(item))
  return entry && entry.items.length > 1 ? entry : undefined
}

export function matchesPath(to: string, pathname: string): boolean {
  if (to === '/') return pathname === '/'
  return pathname === to || pathname.startsWith(`${to}/`)
}

export function activeNavItem(nav: Nav, pathname: string): NavItem | undefined {
  let best: { item: NavItem; length: number } | undefined
  for (const item of navItems(nav)) {
    for (const path of [item.to, ...(item.also ?? [])]) {
      if (matchesPath(path, pathname) && (!best || path.length > best.length))
        best = { item, length: path.length }
    }
  }
  return best?.item
}

export function modeHome(nav: Nav, mode: NavMode): string | undefined {
  return navItems(nav, mode).find((item) => item.group !== 'footer')?.to
}

export function defaultMode(session: Session): NavMode {
  return availableModes(session)[0] ?? 'me'
}

export function homePath(nav: Nav, session: Session): string | undefined {
  const first = defaultMode(session)
  return (
    modeHome(nav, first) ??
    availableModes(session)
      .map((mode) => modeHome(nav, mode))
      .find(Boolean)
  )
}
