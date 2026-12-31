import { useCallback } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router'
import { hasScreenBelow } from '../../phone/go-back.js'

export const officeRoute = '/me/office'

const kinds = ['room', 'desk', 'booking'] as const

export type OfficeSheet = { kind: (typeof kinds)[number]; id: string }

export function sheetPath({ kind, id }: OfficeSheet): string {
  return `${officeRoute}?${kind}=${encodeURIComponent(id)}`
}

export function sheetOf(params: URLSearchParams): OfficeSheet | null {
  for (const kind of kinds) {
    const id = params.get(kind)
    if (id) return { kind, id }
  }
  return null
}

export const roomBookingPath = (roomId: string) => `${officeRoute}/rooms/${encodeURIComponent(roomId)}/new`

export const changeBookingPath = (bookingId: string) =>
  `${officeRoute}/bookings/${encodeURIComponent(bookingId)}/edit`

export function useOfficeSheet(): {
  sheet: OfficeSheet | null
  open: (sheet: OfficeSheet) => void
  close: () => void
} {
  const [params] = useSearchParams()
  const { state } = useLocation()
  const navigate = useNavigate()
  const openedHere = (state as { sheet?: boolean } | null)?.sheet === true
  const open = useCallback(
    (sheet: OfficeSheet) => {
      navigate(sheetPath(sheet), { state: { sheet: true }, preventScrollReset: true })
    },
    [navigate],
  )
  const close = useCallback(() => {
    if (openedHere && hasScreenBelow()) navigate(-1)
    else navigate(officeRoute, { replace: true, preventScrollReset: true })
  }, [navigate, openedHere])
  return { sheet: sheetOf(params), open, close }
}
