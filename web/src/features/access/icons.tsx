import {
  AppStoreLogo,
  FigmaLogo,
  GithubLogo,
  GoogleLogo,
  GooglePlayLogo,
  type Icon,
  SlackLogo,
} from '@phosphor-icons/react'
import {
  BugIcon,
  ChartBarIcon,
  ChartLineUpIcon,
  CloudIcon,
  DatabaseIcon,
  FlowerIcon,
  HandshakeIcon,
  KanbanIcon,
  KeyIcon,
  LockSimpleIcon,
  PencilSimpleIcon,
  PhoneIcon,
  PulseIcon,
  RocketIcon,
  ShieldCheckIcon,
  SlidersHorizontalIcon,
  TreeIcon,
} from '../../ui/icons.js'

const icons: Record<string, Icon> = {
  'app-store': AppStoreLogo,
  bug: BugIcon,
  'chart-bar': ChartBarIcon,
  'chart-line-up': ChartLineUpIcon,
  cloud: CloudIcon,
  database: DatabaseIcon,
  'figma-logo': FigmaLogo,
  flower: FlowerIcon,
  'github-logo': GithubLogo,
  'google-logo': GoogleLogo,
  'google-play': GooglePlayLogo,
  handshake: HandshakeIcon,
  kanban: KanbanIcon,
  key: KeyIcon,
  lock: LockSimpleIcon,
  pencil: PencilSimpleIcon,
  phone: PhoneIcon,
  pulse: PulseIcon,
  rocket: RocketIcon,
  'shield-check': ShieldCheckIcon,
  'slack-logo': SlackLogo,
  sliders: SlidersHorizontalIcon,
  tree: TreeIcon,
}

export function SystemIcon({ icon }: { icon: string | null }) {
  const Component = (icon && icons[icon]) || KeyIcon
  return <Component aria-hidden="true" className="ac-sys-icon" />
}
