import { CaretDown } from '@phosphor-icons/react'
import { useState } from 'react'
import { Dialog } from '../ui/dialog.js'
import { RadioGroup } from '../ui/radio-group.js'
import { haptic } from './app-bridge.js'

export function PhonePick<V extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string
  options: readonly { value: V; label: string }[]
  value: V
  onChange: (value: V) => void
}) {
  const [open, setOpen] = useState(false)
  const chosen = options.find((option) => option.value === value) ?? options[0]
  return (
    <>
      <button
        type="button"
        className="phn-pick"
        aria-haspopup="dialog"
        onClick={() => {
          haptic('tap')
          setOpen(true)
        }}
      >
        <span className="e-visually-hidden">{label}: </span>
        <span className="phn-cut">{chosen?.label}</span>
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
