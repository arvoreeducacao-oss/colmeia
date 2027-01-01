import { createContext, useContext } from 'react'

export const CalendarSheetContext = createContext(false)

export const useCalendarSheet = (): boolean => useContext(CalendarSheetContext)
