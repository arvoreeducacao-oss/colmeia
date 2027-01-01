import { createContext, useContext } from 'react'
import type { Feature } from '../app/feature.js'
import type { Status } from '../ui/status-dot.js'
import type { Destination } from './destinations.js'
import { arrangeToday, type Today } from './today.js'

export type PhoneNotice = {
  text: string
  tone: Status
  action?: { label: string; run: () => void }
}

export type PhoneFrame = {
  features: readonly Feature[]
  destinations: readonly Destination[]
  signOut: () => void
}

export const PhoneFrameContext = createContext<PhoneFrame | null>(null)

export function usePhoneFrame(): PhoneFrame {
  const frame = useContext(PhoneFrameContext)
  if (!frame) throw new Error('usePhoneFrame must be used inside PhoneShell')
  return frame
}

export const useInPhoneFrame = (): boolean => useContext(PhoneFrameContext) !== null

const silent = () => undefined

export const PhoneNoticeContext = createContext<(notice: PhoneNotice) => void>(silent)

export const usePhoneNotice = () => useContext(PhoneNoticeContext)

export const TodayContext = createContext<Today>(arrangeToday([], '2000-01-01'))

export const useToday = (): Today => useContext(TodayContext)
