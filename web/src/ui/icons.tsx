import { type Icon, IconContext } from '@phosphor-icons/react'
import { forwardRef, useContext, useId } from 'react'
import { drawings, filledDrawings, type IconPath } from './icon-drawings.js'

type DrawingName = keyof typeof drawings

const filled: Partial<Record<DrawingName, IconPath[]>> = filledDrawings

const besideText = '1 1 22 22'

function Shapes({ shapes }: { shapes: readonly IconPath[] }) {
  return shapes.map(({ d, line, solid, holes }) => (
    <path
      key={d}
      d={d}
      fill={solid ? 'currentColor' : 'none'}
      fillRule={holes ? 'evenodd' : undefined}
      stroke={line ? 'currentColor' : undefined}
      strokeWidth={line}
      strokeLinecap={line ? 'round' : undefined}
      strokeLinejoin={line ? 'round' : undefined}
    />
  ))
}

function CutShapes({ shapes }: { shapes: readonly IconPath[] }) {
  const mask = useId()
  return (
    <>
      <mask id={mask} maskUnits="userSpaceOnUse" x="0" y="0" width="24" height="24">
        <path d="M0 0h24v24H0z" fill="#fff" />
        <g color="#000">
          <Shapes shapes={shapes.filter((shape) => shape.cut)} />
        </g>
      </mask>
      <g mask={`url(#${mask})`}>
        <Shapes shapes={shapes.filter((shape) => !shape.cut)} />
      </g>
    </>
  )
}

function drawn(name: DrawingName): Icon {
  const shape: Icon = forwardRef(({ size = '1em', weight, mirrored, ...rest }, ref) => {
    const around = useContext(IconContext)
    const shapes: readonly IconPath[] =
      ((weight ?? around.weight) === 'fill' ? filled[name] : undefined) ?? drawings[name]
    return (
      <svg
        ref={ref}
        xmlns="http://www.w3.org/2000/svg"
        width={size}
        height={size}
        viewBox={besideText}
        fill="none"
        aria-hidden="true"
        transform={mirrored ? 'scale(-1, 1)' : undefined}
        {...rest}
      >
        {shapes.some((shape) => shape.cut) ? <CutShapes shapes={shapes} /> : <Shapes shapes={shapes} />}
      </svg>
    )
  })
  shape.displayName = `${name}Icon`
  return shape
}

export const ArmchairIcon = drawn('Armchair')
export const ArrowClockwiseIcon = drawn('ArrowClockwise')
export const ArrowCounterClockwiseIcon = drawn('ArrowCounterClockwise')
export const ArrowSquareOutIcon = drawn('ArrowSquareOut')
export const ArrowsClockwiseIcon = drawn('ArrowsClockwise')
export const ArrowsInSimpleIcon = drawn('ArrowsInSimple')
export const ArrowsOutSimpleIcon = drawn('ArrowsOutSimple')
export const BabyIcon = drawn('Baby')
export const BarbellIcon = drawn('Barbell')
export const BookOpenIcon = drawn('BookOpen')
export const BooksIcon = drawn('Books')
export const BriefcaseIcon = drawn('Briefcase')
export const BrowserIcon = drawn('Browser')
export const BugIcon = drawn('Bug')
export const BuildingsIcon = drawn('Buildings')
export const CalendarBlankIcon = drawn('CalendarBlank')
export const CalendarCheckIcon = drawn('CalendarCheck')
export const CalendarXIcon = drawn('CalendarX')
export const CardsIcon = drawn('Cards')
export const ChartBarIcon = drawn('ChartBar')
export const ChartLineUpIcon = drawn('ChartLineUp')
export const ChatCircleIcon = drawn('ChatCircle')
export const ChatCircleDotsIcon = drawn('ChatCircleDots')
export const ChatCircleTextIcon = drawn('ChatCircleText')
export const CheckCircleIcon = drawn('CheckCircle')
export const ClipboardTextIcon = drawn('ClipboardText')
export const ClockIcon = drawn('Clock')
export const ClockCounterClockwiseIcon = drawn('ClockCounterClockwise')
export const CloudIcon = drawn('Cloud')
export const CloudArrowUpIcon = drawn('CloudArrowUp')
export const CodeIcon = drawn('Code')
export const ColumnsIcon = drawn('Columns')
export const CompassIcon = drawn('Compass')
export const CopyIcon = drawn('Copy')
export const CurrencyCircleDollarIcon = drawn('CurrencyCircleDollar')
export const DatabaseIcon = drawn('Database')
export const DesktopIcon = drawn('Desktop')
export const DeviceMobileIcon = drawn('DeviceMobile')
export const DiamondIcon = drawn('Diamond')
export const DoorIcon = drawn('Door')
export const DoorOpenIcon = drawn('DoorOpen')
export const DownloadSimpleIcon = drawn('DownloadSimple')
export const EarIcon = drawn('Ear')
export const EnvelopeSimpleIcon = drawn('EnvelopeSimple')
export const ExamIcon = drawn('Exam')
export const ExportIcon = drawn('Export')
export const EyeIcon = drawn('Eye')
export const EyeSlashIcon = drawn('EyeSlash')
export const FileIcon = drawn('File')
export const FileTextIcon = drawn('FileText')
export const FireIcon = drawn('Fire')
export const FishIcon = drawn('Fish')
export const FlagIcon = drawn('Flag')
export const FlowArrowIcon = drawn('FlowArrow')
export const FlowerIcon = drawn('Flower')
export const FolderIcon = drawn('Folder')
export const ForkKnifeIcon = drawn('ForkKnife')
export const GiftIcon = drawn('Gift')
export const GlobeIcon = drawn('Globe')
export const GraphIcon = drawn('Graph')
export const HandCoinsIcon = drawn('HandCoins')
export const HandHeartIcon = drawn('HandHeart')
export const HandshakeIcon = drawn('Handshake')
export const HeadsetIcon = drawn('Headset')
export const HeartIcon = drawn('Heart')
export const HeartBreakIcon = drawn('HeartBreak')
export const HeartbeatIcon = drawn('Heartbeat')
export const HourglassMediumIcon = drawn('HourglassMedium')
export const HouseIcon = drawn('House')
export const IdentificationBadgeIcon = drawn('IdentificationBadge')
export const IdentificationCardIcon = drawn('IdentificationCard')
export const InfoIcon = drawn('Info')
export const KanbanIcon = drawn('Kanban')
export const KeyIcon = drawn('Key')
export const KeyReturnIcon = drawn('KeyReturn')
export const LifebuoyIcon = drawn('Lifebuoy')
export const LightbulbIcon = drawn('Lightbulb')
export const LightningIcon = drawn('Lightning')
export const LinkIcon = drawn('Link')
export const ListIcon = drawn('List')
export const ListChecksIcon = drawn('ListChecks')
export const LockKeyIcon = drawn('LockKey')
export const LockSimpleIcon = drawn('LockSimple')
export const MapPinIcon = drawn('MapPin')
export const MedalIcon = drawn('Medal')
export const MegaphoneIcon = drawn('Megaphone')
export const MicrophoneIcon = drawn('Microphone')
export const MinusCircleIcon = drawn('MinusCircle')
export const MonitorPlayIcon = drawn('MonitorPlay')
export const NotebookIcon = drawn('Notebook')
export const PaperPlaneTiltIcon = drawn('PaperPlaneTilt')
export const PaperclipIcon = drawn('Paperclip')
export const PasswordIcon = drawn('Password')
export const PauseIcon = drawn('Pause')
export const PencilSimpleIcon = drawn('PencilSimple')
export const PhoneIcon = drawn('Phone')
export const PhoneCallIcon = drawn('PhoneCall')
export const PhoneDisconnectIcon = drawn('PhoneDisconnect')
export const PlantIcon = drawn('Plant')
export const PlayIcon = drawn('Play')
export const PlugIcon = drawn('Plug')
export const PlusCircleIcon = drawn('PlusCircle')
export const PrinterIcon = drawn('Printer')
export const ProhibitIcon = drawn('Prohibit')
export const PulseIcon = drawn('Pulse')
export const QuestionIcon = drawn('Question')
export const ReceiptIcon = drawn('Receipt')
export const RocketIcon = drawn('Rocket')
export const RowsIcon = drawn('Rows')
export const RulerIcon = drawn('Ruler')
export const ScalesIcon = drawn('Scales')
export const ScrollIcon = drawn('Scroll')
export const SealCheckIcon = drawn('SealCheck')
export const ShieldCheckIcon = drawn('ShieldCheck')
export const ShieldWarningIcon = drawn('ShieldWarning')
export const SidebarSimpleIcon = drawn('SidebarSimple')
export const SignOutIcon = drawn('SignOut')
export const SirenIcon = drawn('Siren')
export const SlidersHorizontalIcon = drawn('SlidersHorizontal')
export const SparkleIcon = drawn('Sparkle')
export const StackIcon = drawn('Stack')
export const StudentIcon = drawn('Student')
export const TargetIcon = drawn('Target')
export const TerminalWindowIcon = drawn('TerminalWindow')
export const ThermometerIcon = drawn('Thermometer')
export const ToolboxIcon = drawn('Toolbox')
export const ToothIcon = drawn('Tooth')
export const TrashIcon = drawn('Trash')
export const TreeIcon = drawn('Tree')
export const TrendUpIcon = drawn('TrendUp')
export const TrophyIcon = drawn('Trophy')
export const UploadSimpleIcon = drawn('UploadSimple')
export const UserIcon = drawn('User')
export const UserMinusIcon = drawn('UserMinus')
export const UserPlusIcon = drawn('UserPlus')
export const VideoCameraIcon = drawn('VideoCamera')
export const WarningIcon = drawn('Warning')
export const WarningCircleIcon = drawn('WarningCircle')
export const WifiSlashIcon = drawn('WifiSlash')
export const WrenchIcon = drawn('Wrench')
export const XCircleIcon = drawn('XCircle')
