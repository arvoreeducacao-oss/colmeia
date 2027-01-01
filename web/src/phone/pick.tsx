import { CaretDown } from '@phosphor-icons/react'
import { useState } from 'react'
import { Dialog } from '../ui/dialog.js'
import { FieldNotes, useFieldIds } from '../ui/field.js'
import { RadioGroup } from '../ui/radio-group.js'
import { haptic } from './app-bridge.js'

type PickProps<V extends string> = {
  label: string
  options: readonly { value: V; label: string }[]
  value: V | null
  placeholder?: string
  missing?: boolean
  describedBy?: string
  onChange: (value: V) => void
}

export function PhonePick<V extends string>({
  label,
  options,
  value,
  placeholder,
  missing = false,
  describedBy,
  onChange,
}: PickProps<V>) {
  const [open, setOpen] = useState(false)
  const chosen =
    options.find((option) => option.value === value) ?? (placeholder === undefined ? options[0] : undefined)
  return (
    <>
      <button
        type="button"
        className="phn-pick"
        aria-haspopup="dialog"
        aria-describedby={describedBy}
        data-missing={missing || undefined}
        onClick={() => {
          haptic('tap')
          setOpen(true)
        }}
      >
        <span className="e-visually-hidden">{label}: </span>
        <span className={chosen ? 'phn-cut' : 'phn-cut is-empty'}>{chosen?.label ?? placeholder}</span>
        <CaretDown weight="bold" aria-hidden="true" />
      </button>
      <Dialog open={open} onClose={() => setOpen(false)} title={label}>
        <RadioGroup
          label={label}
          hideLabel
          className="phn-options"
          options={options}
          value={chosen?.value ?? null}
          onChange={(next) => {
            haptic('pick')
            onChange(next)
            setOpen(false)
          }}
        />
      </Dialog>
    </>
  )
}

export function PickField<V extends string>({
  hint,
  error,
  ...pick
}: Omit<PickProps<V>, 'missing' | 'describedBy'> & { hint?: string; error?: string }) {
  const ids = useFieldIds({ hint, error })
  return (
    <div className="e-field">
      <span className="e-label" aria-hidden="true">
        {pick.label}
      </span>
      <PhonePick {...pick} missing={error !== undefined} describedBy={ids.describedBy} />
      <FieldNotes ids={ids} hint={hint} error={error} />
    </div>
  )
}
