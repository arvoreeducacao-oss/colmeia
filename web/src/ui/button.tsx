import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { Link, type LinkProps } from 'react-router'
import { useHold } from './hold.js'

type Look = { variant?: 'default' | 'primary' | 'quiet' | 'tertiary'; size?: 'sm' | 'md' | 'lg' }

function className({ variant = 'default', size = 'md' }: Look, extra?: string): string {
  return ['e-btn', `e-btn-${variant}`, size === 'md' ? '' : `e-btn-${size}`, extra ?? '']
    .filter(Boolean)
    .join(' ')
}

export function Button({
  variant,
  size,
  className: extra,
  type = 'button',
  sends = false,
  disabled,
  ...props
}: Look & ButtonHTMLAttributes<HTMLButtonElement> & { sends?: boolean; children: ReactNode }) {
  const held = useHold() !== null
  return (
    <button
      type={type}
      className={className({ variant, size }, extra)}
      disabled={disabled || (sends && held)}
      {...props}
    />
  )
}

export function ButtonLink({ variant, size, className: extra, ...props }: Look & LinkProps) {
  return <Link className={className({ variant, size }, extra)} {...props} />
}
