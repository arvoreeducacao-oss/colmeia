import { useCallback } from 'react'
import { useNavigate } from 'react-router'

export function hasScreenBelow(state: unknown = globalThis.window?.history.state): boolean {
  const entry = state as { idx?: number } | null | undefined
  return (entry?.idx ?? 0) > 0
}

export function parentOfPage(pathname: string, above: string, own?: string): string {
  return above === pathname ? above : (own ?? above)
}

export function useGoBack(parent: string, mask?: string): () => void {
  const navigate = useNavigate()
  return useCallback(() => {
    if (hasScreenBelow()) navigate(-1)
    else navigate(parent, { replace: true, mask })
  }, [mask, navigate, parent])
}
