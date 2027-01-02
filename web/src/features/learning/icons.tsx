import type { Icon } from '@phosphor-icons/react'
import { ChatsIcon, SearchIcon, TracksIcon } from '../../ui/bar-icons.js'
import {
  CardsIcon,
  ChatCircleDotsIcon,
  ClipboardTextIcon,
  EarIcon,
  EnvelopeSimpleIcon,
  FileTextIcon,
  HandHeartIcon,
  LightningIcon,
  ListChecksIcon,
  MonitorPlayIcon,
  PasswordIcon,
  SirenIcon,
  StudentIcon,
  TrophyIcon,
} from '../../ui/icons.js'
import type { LessonKind } from './api.js'

const kindIcons: Record<LessonKind, Icon> = {
  judge: CardsIcon,
  spot: SearchIcon,
  choice: ListChecksIcon,
  chat: ChatsIcon,
  challenge: LightningIcon,
  trophy: TrophyIcon,
  video: MonitorPlayIcon,
  material: FileTextIcon,
  track: TracksIcon,
  survey: ClipboardTextIcon,
}

const unitIcons: Record<string, Icon> = {
  'chat-circle-dots': ChatCircleDotsIcon,
  'chats-circle': ChatsIcon,
  ear: EarIcon,
  'envelope-simple': EnvelopeSimpleIcon,
  'hand-heart': HandHeartIcon,
  password: PasswordIcon,
  siren: SirenIcon,
  student: StudentIcon,
  trophy: TrophyIcon,
}

export function KindIcon({ kind, className }: { kind: LessonKind; className?: string }) {
  const IconComponent = kindIcons[kind]
  return <IconComponent aria-hidden="true" className={className} />
}

export function UnitIcon({ icon, className }: { icon: string | null; className?: string }) {
  const IconComponent = (icon ? unitIcons[icon] : undefined) ?? TracksIcon
  return <IconComponent aria-hidden="true" className={className} />
}
