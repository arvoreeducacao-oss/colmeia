import { type Status, StatusDot } from '../ui/status-dot.js'

export type PhoneNumber = { value: string; beside?: string | null; label: string; status?: Status | null }

export function PhoneNumbers({ label, numbers }: { label: string; numbers: readonly PhoneNumber[] }) {
  return (
    <ul className="phn-numbers" aria-label={label}>
      {numbers.map(({ value, beside, label: what, status }) => (
        <li key={what}>
          <b>
            {value}
            {beside ? <small> {beside}</small> : null}
            {status ? <StatusDot status={status} /> : null}
          </b>
          <span>{what}</span>
        </li>
      ))}
    </ul>
  )
}
