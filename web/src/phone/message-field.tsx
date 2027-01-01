import { ArrowUp } from '@phosphor-icons/react'
import { type FormEvent, useLayoutEffect, useRef } from 'react'
import { useHold } from '../ui/hold.js'
import { Textarea } from '../ui/input.js'

export function MessageField({
  label,
  placeholder,
  sendLabel,
  value,
  minLength = 1,
  maxLength,
  busy,
  onChange,
  onSend,
}: {
  label: string
  placeholder: string
  sendLabel: string
  value: string
  minLength?: number
  maxLength: number
  busy: boolean
  onChange: (value: string) => void
  onSend: () => void
}) {
  const field = useRef<HTMLTextAreaElement>(null)
  const waits = useHold() !== null || busy || value.trim().length < minLength
  useLayoutEffect(() => {
    const element = field.current
    if (!element) return
    element.style.height = 'auto'
    if (value) element.style.height = `${element.scrollHeight}px`
  }, [value])
  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (!waits) onSend()
  }
  return (
    <form className="phn-say" onSubmit={submit}>
      <Textarea
        ref={field}
        rows={1}
        aria-label={label}
        placeholder={placeholder}
        maxLength={maxLength}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
      <button type="submit" aria-label={sendLabel} disabled={waits}>
        <ArrowUp weight="bold" aria-hidden="true" />
      </button>
    </form>
  )
}
