import { CaretRight } from '@phosphor-icons/react'
import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { ArrowSquareOutIcon } from '../ui/icons.js'
import { type Status, StatusDot } from '../ui/status-dot.js'
import { haptic } from './app-bridge.js'
import { phoneMessages } from './messages.js'

export function PhoneGroup({
  id,
  title,
  count,
  aside,
  children,
}: {
  id: string
  title: string
  count?: number
  aside?: ReactNode
  children: ReactNode
}) {
  return (
    <section aria-labelledby={id}>
      <div className="phn-group-title">
        <h2 id={id}>{title}</h2>
        {count === undefined ? null : <span className="phn-group-count">{count}</span>}
        {aside}
      </div>
      {children}
    </section>
  )
}

export function PhoneRow({
  leading,
  title,
  detail,
  status,
  whole = false,
  aside,
  to,
  href,
  onOpen,
}: {
  leading?: ReactNode
  title: string
  detail?: ReactNode
  status?: Status | null
  whole?: boolean
  aside?: ReactNode
  to?: string
  href?: string
  onOpen?: () => void
}) {
  const content = (
    <>
      {leading}
      <span className={whole ? 'phn-row-text is-whole' : 'phn-row-text'}>
        <span className="phn-row-title">{title}</span>
        {detail ? (
          <span className="phn-row-detail">
            {status ? <StatusDot status={status} /> : null}
            <span className={whole ? undefined : 'phn-cut'}>{detail}</span>
          </span>
        ) : null}
      </span>
      {aside}
      {to || onOpen ? <CaretRight className="phn-row-go" weight="bold" aria-hidden="true" /> : null}
    </>
  )
  if (to)
    return (
      <Link className="phn-row" to={to}>
        {content}
      </Link>
    )
  if (href)
    return (
      <a className="phn-row" href={href} target="_blank" rel="noreferrer noopener">
        {content}
        <span className="e-visually-hidden">{phoneMessages.ask.newTab}</span>
        <ArrowSquareOutIcon className="phn-row-go" weight="bold" aria-hidden="true" />
      </a>
    )
  if (!onOpen) return <div className="phn-row">{content}</div>
  return (
    <button
      type="button"
      className="phn-row"
      aria-haspopup="dialog"
      onClick={() => {
        haptic('tap')
        onOpen()
      }}
    >
      {content}
    </button>
  )
}
