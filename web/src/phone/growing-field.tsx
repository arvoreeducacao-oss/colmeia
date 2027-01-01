import { type ReactNode, useId } from 'react'
import { useAutoGrow } from '../ui/auto-grow.js'
import { Textarea } from '../ui/input.js'

export function GrowingField({
  label,
  hideLabel = false,
  value,
  max,
  placeholder,
  note,
  onChange,
}: {
  label: string
  hideLabel?: boolean
  value: string
  max: number
  placeholder?: string
  note?: ReactNode
  onChange: (value: string) => void
}) {
  const id = useId()
  const ref = useAutoGrow(value)
  return (
    <div className="e-field">
      <label className={hideLabel ? 'e-visually-hidden' : 'e-label'} htmlFor={id}>
        {label}
      </label>
      <Textarea
        ref={ref}
        id={id}
        className="is-growing"
        rows={3}
        maxLength={max}
        placeholder={placeholder}
        aria-describedby={note ? `${id}-note` : undefined}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
      {note ? <div id={`${id}-note`}>{note}</div> : null}
    </div>
  )
}
