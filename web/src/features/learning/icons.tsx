import {
  Cards,
  ChatCircleDots,
  ClipboardText,
  Ear,
  EnvelopeSimple,
  FileText,
  HandHeart,
  type Icon,
  Lightning,
  ListChecks,
  MonitorPlay,
  Password,
  Siren,
  Student,
  Trophy,
} from '@phosphor-icons/react'
import { ChatsIcon, SearchIcon, TracksIcon } from '../../ui/bar-icons.js'
import type { LessonKind } from './api.js'

const kindIcons: Record<LessonKind, Icon> = {
  judge: Cards,
  spot: SearchIcon,
  choice: ListChecks,
  chat: ChatsIcon,
  challenge: Lightning,
  trophy: Trophy,
  video: MonitorPlay,
  material: FileText,
  track: TracksIcon,
  survey: ClipboardText,
}

const unitIcons: Record<string, Icon> = {
  'chat-circle-dots': ChatCircleDots,
  'chats-circle': ChatsIcon,
  ear: Ear,
  'envelope-simple': EnvelopeSimple,
  'hand-heart': HandHeart,
  password: Password,
  siren: Siren,
  student: Student,
  trophy: Trophy,
}

export function KindIcon({ kind, className }: { kind: LessonKind; className?: string }) {
  const IconComponent = kindIcons[kind]
  return <IconComponent aria-hidden="true" className={className} />
}

export function UnitIcon({ icon, className }: { icon: string | null; className?: string }) {
  const IconComponent = (icon ? unitIcons[icon] : undefined) ?? TracksIcon
  return <IconComponent aria-hidden="true" className={className} />
}
