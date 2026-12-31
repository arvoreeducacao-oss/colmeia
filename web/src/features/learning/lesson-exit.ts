import { useCallback } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { hasScreenBelow } from '../../phone/go-back.js'
import { trackRoute } from './my-tracks-page.js'

export type FromTrack = { fromTrack?: boolean }

export function useBackToTrack(trackId: string): () => void {
  const navigate = useNavigate()
  const { state } = useLocation()
  const fromTrack = (state as FromTrack | null)?.fromTrack === true
  return useCallback(() => {
    if (fromTrack && hasScreenBelow()) navigate(-1)
    else navigate(trackRoute(trackId), { replace: true })
  }, [navigate, fromTrack, trackId])
}
