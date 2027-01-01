import { plural } from '../../i18n/format.js'
import { messages } from './messages.js'

const weekSlots = ['w12', 'w11', 'w10', 'w9', 'w8', 'w7', 'w6', 'w5', 'w4', 'w3', 'w2', 'w1'] as const

export function Weeks({ weeks }: { weeks: readonly number[] }) {
  const talked = weeks.filter((count) => count > 0).length
  const label = plural(talked, messages.leader.cadence.weeksLabel)
  return (
    <span className="ld-weeks" role="img" aria-label={label} title={label}>
      {weekSlots.map((slot, index) => (
        <i key={slot} className={(weeks[index] ?? 0) > 0 ? 'ld-week ld-week-talked' : 'ld-week'} />
      ))}
    </span>
  )
}
