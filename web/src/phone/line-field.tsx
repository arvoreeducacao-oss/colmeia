import type { InputHTMLAttributes } from 'react'
import { FieldLabel, FieldNotes, useFieldIds } from '../ui/field.js'
import { Input } from '../ui/input.js'

export function LineField({
  label,
  optional,
  hint,
  error,
  value,
  onChange,
  ...input
}: {
  label: string
  optional?: string
  hint?: string
  error?: string
  value: string
  onChange: (value: string) => void
} & Pick<
  InputHTMLAttributes<HTMLInputElement>,
  'type' | 'inputMode' | 'maxLength' | 'placeholder' | 'autoCapitalize'
>) {
  const ids = useFieldIds({ hint, error })
  return (
    <div className="e-field">
      <FieldLabel
        ids={ids}
        label={
          optional ? (
            <>
              {label} <span className="phn-optional">{optional}</span>
            </>
          ) : (
            label
          )
        }
      />
      <Input
        {...input}
        id={ids.controlId}
        value={value}
        autoComplete="off"
        aria-invalid={error ? true : undefined}
        aria-describedby={ids.describedBy}
        onChange={(event) => onChange(event.target.value)}
      />
      <FieldNotes ids={ids} hint={hint} error={error} />
    </div>
  )
}
