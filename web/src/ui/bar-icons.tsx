import { type Icon, IconContext } from '@phosphor-icons/react'
import { forwardRef, useContext } from 'react'

type Mark =
  | { d: string; width: number }
  | { d: string; solid: 'nonzero' | 'evenodd' }
  | { cx: number; cy: number; r: number; width: number }
  | { cx: number; cy: number; r: number; solid: 'nonzero' }

export type BarIcon = readonly Mark[]

const line = (d: string, width = 2): Mark => ({ d, width })
const solid = (d: string): Mark => ({ d, solid: 'nonzero' })
const cut = (d: string): Mark => ({ d, solid: 'evenodd' })
const ring = (cx: number, cy: number, r: number): Mark => ({ cx, cy, r, width: 2 })
const disc = (cx: number, cy: number, r: number): Mark => ({ cx, cy, r, solid: 'nonzero' })

const sunRays = line('M12 3.6v2M5.3 6.5l1.4 1.4M18.7 6.5l-1.4 1.4')

export const barIcons = {
  today: [
    line(
      'M4 11.3c0-1.2.55-2.35 1.5-3.1l4.05-3.25a3.9 3.9 0 0 1 4.9 0L18.5 8.2A4 4 0 0 1 20 11.3V15.6a4.4 4.4 0 0 1-4.4 4.4H8.4A4.4 4.4 0 0 1 4 15.6z',
    ),
    line('M9.4 15.4h5.2'),
  ],
  todayOn: [
    cut(
      'M3 11.3c0-1.5.68-2.93 1.86-3.87L8.92 4.17a4.9 4.9 0 0 1 6.16 0l4.06 3.26A4.95 4.95 0 0 1 21 11.3v4.3a5.4 5.4 0 0 1-5.4 5.4H8.4A5.4 5.4 0 0 1 3 15.6zM9.4 14.4h5.2a1 1 0 0 1 0 2h-5.2a1 1 0 0 1 0-2z',
    ),
  ],
  timeOff: [line('M6.8 15.6a5.2 5.2 0 0 1 10.4 0'), sunRays, line('M3.6 15.6h16.8M8 19.6h8')],
  timeOffOn: [solid('M5.8 15.6a6.2 6.2 0 0 1 12.4 0z'), sunRays, line('M3.6 15.6h16.8M8 19.6h8', 2.2)],
  office: [
    line('M5 20V7a3 3 0 0 1 3-3h3a3 3 0 0 1 3 3v13M14 10h2a3 3 0 0 1 3 3v7'),
    line('M3 20h18M8.7 8.5h1.6M8.7 12.5h1.6'),
  ],
  officeOn: [
    cut(
      'M4 20V7a4 4 0 0 1 4-4h3a4 4 0 0 1 4 4v13zM8.2 7.5h2.6a1 1 0 0 1 0 2H8.2a1 1 0 0 1 0-2zM8.2 11.5h2.6a1 1 0 0 1 0 2H8.2a1 1 0 0 1 0-2z',
    ),
    solid('M16.4 9.2A4 4 0 0 1 20 13.2V20h-3.6z'),
    line('M3 20h18', 2.2),
  ],
  tracks: [
    ring(6, 18.3, 2.3),
    ring(18, 5.7, 2.3),
    line('M11 18.3h4.35a3.15 3.15 0 0 0 0-6.3h-6.7a3.15 3.15 0 0 1 0-6.3H13'),
  ],
  tracksOn: [
    disc(6, 18.3, 3.4),
    disc(18, 5.7, 3.4),
    line('M9 18.3h6.35a3.15 3.15 0 0 0 0-6.3h-6.7a3.15 3.15 0 0 1 0-6.3H15', 2.4),
  ],
  team: [
    ring(9.2, 8.2, 3.7),
    line('M3 19.2c.5-3.1 3-5.1 6.2-5.1s5.7 2 6.2 5.1'),
    line('M15.8 4.9a3.7 3.7 0 0 1 0 6.6M18.3 14.7c1.5.8 2.5 2.4 2.8 4.5'),
  ],
  teamOn: [
    disc(9.2, 8, 4.5),
    solid('M9.2 13.8c-3.7 0-6.7 2.3-7.2 5.4a1 1 0 0 0 1 1.2h12.4a1 1 0 0 0 1-1.2c-.5-3.1-3.5-5.4-7.2-5.4z'),
    line('M16.2 4.7a3.8 3.8 0 0 1 0 6.6M19.1 14.9c1.3.9 2.1 2.5 2.4 4.3', 2.2),
  ],
  ask: [line('M12 5v14M5 12h14', 2.3)],
  inbox: [
    line('M9 4h6a5 5 0 0 1 5 5v6a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5V9a5 5 0 0 1 5-5z'),
    line(
      'M4.2 13.4h2.9c.75 0 1.4.4 1.75 1.05l.15.3c.35.65 1 1.05 1.75 1.05h2.5c.75 0 1.4-.4 1.75-1.05l.15-.3c.35-.65 1-1.05 1.75-1.05h2.9',
    ),
  ],
  chats: [
    line(
      'M9.4 8.4A6.1 6.1 0 1 1 6.69 19.96L4.57 20.56A.76.76 0 0 1 3.64 19.63L3.94 17.21A6.1 6.1 0 0 1 9.4 8.4z',
    ),
    line('M11.28 5.39A5.1 5.1 0 1 1 18.48 12.47'),
  ],
  chatsOn: [
    solid(
      'M9.4 7.4A7.1 7.1 0 1 1 6.24 20.86L3.78 21.55A.89.89 0 0 1 2.69 20.47L3.04 17.66A7.1 7.1 0 0 1 9.4 7.4z',
    ),
    solid('M9.97 5.62A6.1 6.1 0 1 1 18.27 13.78A8.9 8.9 0 0 0 9.97 5.62z'),
  ],
  search: [ring(10.9, 10.9, 6.9), line('M16.2 16.2l4 4', 2.4)],
  settings: [line('M4 8h4.2M14.6 8H20M4 16h5.4M15.8 16H20'), ring(11.4, 8, 2.6), ring(12.6, 16, 2.6)],
  apps: [
    line(
      'M6.3 4h1.8a2.3 2.3 0 0 1 2.3 2.3v1.8a2.3 2.3 0 0 1-2.3 2.3H6.3A2.3 2.3 0 0 1 4 8.1V6.3A2.3 2.3 0 0 1 6.3 4z',
    ),
    line(
      'M15.9 4h1.8A2.3 2.3 0 0 1 20 6.3v1.8a2.3 2.3 0 0 1-2.3 2.3h-1.8a2.3 2.3 0 0 1-2.3-2.3V6.3A2.3 2.3 0 0 1 15.9 4z',
    ),
    line(
      'M6.3 13.6h1.8a2.3 2.3 0 0 1 2.3 2.3v1.8A2.3 2.3 0 0 1 8.1 20H6.3A2.3 2.3 0 0 1 4 17.7v-1.8a2.3 2.3 0 0 1 2.3-2.3z',
    ),
    line(
      'M15.9 13.6h1.8a2.3 2.3 0 0 1 2.3 2.3v1.8a2.3 2.3 0 0 1-2.3 2.3h-1.8a2.3 2.3 0 0 1-2.3-2.3v-1.8a2.3 2.3 0 0 1 2.3-2.3z',
    ),
  ],
  appsOn: [
    solid(
      'M6.3 3h1.8a3.3 3.3 0 0 1 3.3 3.3v1.8a3.3 3.3 0 0 1-3.3 3.3H6.3A3.3 3.3 0 0 1 3 8.1V6.3A3.3 3.3 0 0 1 6.3 3z',
    ),
    solid(
      'M15.9 3h1.8A3.3 3.3 0 0 1 21 6.3v1.8a3.3 3.3 0 0 1-3.3 3.3h-1.8a3.3 3.3 0 0 1-3.3-3.3V6.3A3.3 3.3 0 0 1 15.9 3z',
    ),
    solid(
      'M6.3 12.6h1.8a3.3 3.3 0 0 1 3.3 3.3v1.8A3.3 3.3 0 0 1 8.1 21H6.3A3.3 3.3 0 0 1 3 17.7v-1.8a3.3 3.3 0 0 1 3.3-3.3z',
    ),
    solid(
      'M15.9 12.6h1.8a3.3 3.3 0 0 1 3.3 3.3v1.8a3.3 3.3 0 0 1-3.3 3.3h-1.8a3.3 3.3 0 0 1-3.3-3.3v-1.8a3.3 3.3 0 0 1 3.3-3.3z',
    ),
  ],
  compose: [
    line('M12.2 4H9a5 5 0 0 0-5 5v6a5 5 0 0 0 5 5h6a5 5 0 0 0 5-5v-3.2'),
    solid(
      'M18.4 3.2a1.7 1.7 0 0 1 2.4 2.4l-7.9 7.9a2 2 0 0 1-.9.5l-2.3.6a.25.25 0 0 1-.3-.3l.6-2.3a2 2 0 0 1 .5-.9z',
    ),
  ],
} as const satisfies Record<string, BarIcon>

type Attributes = Record<string, string | number>

function attributesOf(mark: Mark): Attributes {
  const paint: Attributes =
    'width' in mark
      ? {
          fill: 'none',
          stroke: 'currentColor',
          'stroke-width': mark.width,
          'stroke-linecap': 'round',
          'stroke-linejoin': 'round',
        }
      : { fill: 'currentColor', 'fill-rule': mark.solid }
  return 'd' in mark ? { d: mark.d, ...paint } : { cx: mark.cx, cy: mark.cy, r: mark.r, ...paint }
}

export function iconText(icon: BarIcon): string {
  const marks = icon.map((mark) => {
    const attributes = Object.entries(attributesOf(mark))
      .map(([name, value]) => `${name}="${value}"`)
      .join(' ')
    return `<${'d' in mark ? 'path' : 'circle'} ${attributes}/>`
  })
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="24" height="24">${marks.join('')}</svg>`
}

function Marks({ icon }: { icon: BarIcon }) {
  return icon.map((mark) => {
    const paint =
      'width' in mark
        ? {
            fill: 'none',
            stroke: 'currentColor',
            strokeWidth: mark.width,
            strokeLinecap: 'round' as const,
            strokeLinejoin: 'round' as const,
          }
        : { fill: 'currentColor', fillRule: mark.solid }
    return 'd' in mark ? (
      <path key={mark.d} d={mark.d} {...paint} />
    ) : (
      <circle key={`${mark.cx}-${mark.cy}`} cx={mark.cx} cy={mark.cy} r={mark.r} {...paint} />
    )
  })
}

export function BarGlyph({ icon }: { icon: BarIcon }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <Marks icon={icon} />
    </svg>
  )
}

const besideText = '1 1 22 22'

function drawn(name: string, resting: BarIcon, filled: BarIcon = resting): Icon {
  const shape: Icon = forwardRef(({ size = '1em', weight, ...rest }, ref) => {
    const around = useContext(IconContext)
    return (
      <svg ref={ref} width={size} height={size} viewBox={besideText} aria-hidden="true" {...rest}>
        <Marks icon={(weight ?? around.weight) === 'fill' ? filled : resting} />
      </svg>
    )
  })
  shape.displayName = name
  return shape
}

export const AppsIcon = drawn('AppsIcon', barIcons.apps, barIcons.appsOn)
export const ChatsIcon = drawn('ChatsIcon', barIcons.chats, barIcons.chatsOn)
export const ComposeIcon = drawn('ComposeIcon', barIcons.compose)
export const InboxIcon = drawn('InboxIcon', barIcons.inbox)
export const OfficeIcon = drawn('OfficeIcon', barIcons.office, barIcons.officeOn)
export const SearchIcon = drawn('SearchIcon', barIcons.search)
export const SettingsIcon = drawn('SettingsIcon', barIcons.settings)
export const TeamIcon = drawn('TeamIcon', barIcons.team, barIcons.teamOn)
export const TimeOffIcon = drawn('TimeOffIcon', barIcons.timeOff, barIcons.timeOffOn)
export const TracksIcon = drawn('TracksIcon', barIcons.tracks, barIcons.tracksOn)
