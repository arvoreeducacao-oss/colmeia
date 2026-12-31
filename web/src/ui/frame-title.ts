import { createContext, type ReactNode, useContext } from 'react'

export type FrameTitle = (title: ReactNode) => boolean

const nothing: FrameTitle = () => false

export const FrameTitleContext = createContext<FrameTitle>(nothing)

export const useFrameTitle = (): FrameTitle => useContext(FrameTitleContext)
