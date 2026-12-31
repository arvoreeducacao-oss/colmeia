import { useEffect } from 'react'
import { useSearchParams } from 'react-router'
import { markEmailOpened } from './email-board-api.js'

export function useEmailOpened(): void {
  const [params, setParams] = useSearchParams()
  const token = params.get('email')
  useEffect(() => {
    if (!token) return
    void markEmailOpened(token).catch(() => {})
    setParams(
      (current) => {
        const next = new URLSearchParams(current)
        next.delete('email')
        return next
      },
      { replace: true },
    )
  }, [token, setParams])
}
