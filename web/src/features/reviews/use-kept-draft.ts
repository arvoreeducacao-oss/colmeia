import { useCallback, useEffect, useState } from 'react'
import type { ReviewContent } from '../../../../src/reviews/performance/model.js'
import { haptic } from '../../phone/app-bridge.js'
import { usePhoneNotice } from '../../phone/frame.js'
import type { Review } from './performance-api.js'
import { performanceMessages } from './performance-messages.js'
import { startingContent } from './performance-review.js'
import { changedMeanwhile, keepSaved } from './self-review-draft.js'

type Drafted = Pick<Review, 'id' | 'content' | 'suggestion'> & { cycle: Pick<Review['cycle'], 'model'> }

export function useKeptDraft(
  review: Drafted,
  {
    save,
    describe,
    changed,
    onStale,
  }: {
    save: (id: string, content: ReviewContent) => Promise<unknown>
    describe: (error: unknown) => string
    changed: string
    onStale: () => void
  },
) {
  const notify = usePhoneNotice()
  const [content, setContent] = useState(() => startingContent(review.cycle.model, review))
  const [unsaved, setUnsaved] = useState(false)
  const [keeper] = useState(() => keepSaved(content, (next: ReviewContent) => save(review.id, next)))
  const stale = useCallback(() => {
    keeper.drop()
    haptic('wrong')
    notify({ tone: 'warn', text: changed })
    onStale()
  }, [keeper, notify, changed, onStale])
  const keep = useCallback(
    async (quiet = false) => {
      const kept = await keeper.flush()
      setUnsaved(!kept.ok)
      if (kept.ok) return
      if (changedMeanwhile(kept.error)) return stale()
      if (quiet) return
      haptic('wrong')
      notify({
        tone: 'risk',
        text: describe(kept.error),
        action: { label: performanceMessages.failure.retry, run: () => void keep() },
      })
    },
    [keeper, notify, describe, stale],
  )
  useEffect(() => {
    const leave = () => {
      if (document.visibilityState === 'hidden') void keep()
    }
    document.addEventListener('visibilitychange', leave)
    return () => {
      document.removeEventListener('visibilitychange', leave)
      void keep()
    }
  }, [keep])
  const change = (next: ReviewContent) => {
    setContent(next)
    keeper.change(next)
  }
  const sign = async <Signed>(send: (id: string) => Promise<Signed>): Promise<Signed | null> => {
    try {
      const kept = await keeper.flush()
      if (!kept.ok) throw kept.error
      return await send(review.id)
    } catch (error) {
      if (!changedMeanwhile(error)) throw error
      stale()
      return null
    }
  }
  return { content, change, unsaved, keep, sign }
}
