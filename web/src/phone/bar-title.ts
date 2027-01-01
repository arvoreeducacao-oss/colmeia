import { createContext, useContext, useLayoutEffect } from 'react'

export const BarTitleContext = createContext<(title: string | null) => void>(() => undefined)

export function useBarTitle(title: string | null): void {
  const setTitle = useContext(BarTitleContext)
  useLayoutEffect(() => {
    setTitle(title)
    return () => setTitle(null)
  }, [setTitle, title])
}
