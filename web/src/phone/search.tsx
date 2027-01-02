import { X } from '@phosphor-icons/react'
import { useRef } from 'react'
import { SearchIcon } from '../ui/bar-icons.js'
import { phoneMessages } from './messages.js'

export function PhoneSearch({
  label,
  value,
  onChange,
}: {
  label: string
  value: string
  onChange: (value: string) => void
}) {
  const field = useRef<HTMLInputElement>(null)
  return (
    <div className="phn-search">
      <SearchIcon weight="bold" aria-hidden="true" />
      <input
        ref={field}
        type="search"
        aria-label={label}
        placeholder={label}
        value={value}
        enterKeyHint="search"
        onChange={(event) => onChange(event.target.value)}
      />
      {value ? (
        <button
          type="button"
          aria-label={phoneMessages.clearSearch}
          onClick={() => {
            onChange('')
            field.current?.focus()
          }}
        >
          <X weight="bold" aria-hidden="true" />
        </button>
      ) : null}
    </div>
  )
}
