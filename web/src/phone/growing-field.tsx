import { type ReactNode, useId } from 'react'
import { useAutoGrow } from '../ui/auto-grow.js'
import { FieldNotes, joinIds, useFieldIds } from '../ui/field.js'
import { Textarea } from '../ui/input.js'

export function GrowingField({
  label,
  hideLabel = false,
  value,
  max,
  placeholder,
  note,
  error,
  onChange,
}: {
  label: string
  hideLabel?: boolean
  value: string
  max: number
  placeholder?: string
  note?: ReactNode
  error?: string
  onChange: (value: string) => void
}) {
  const id = useId()
  const ids = useFieldIds({ error })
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
        aria-invalid={error ? true : undefined}
        aria-describedby={joinIds(note ? `${id}-note` : null, ids.describedBy)}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
      {note ? <div id={`${id}-note`}>{note}</div> : null}
      <FieldNotes ids={ids} error={error} />
    </div>
  )
}
