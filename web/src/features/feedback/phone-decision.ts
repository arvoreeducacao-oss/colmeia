import { useCallback } from 'react'
import { announceChange } from '../../api/use-resource.js'
import { interpolate } from '../../i18n/format.js'
import { haptic } from '../../phone/app-bridge.js'
import { usePhoneNotice } from '../../phone/frame.js'
import { decide, type Edit, type FeedbackItem, type Mine } from './api.js'
import { feedbackMessages as t } from './messages.js'
import { firstName } from './view.js'

export type Answer = 'confirm' | 'refuse'

const ignore = () => undefined

export function useDecision(onMine: (mine: Mine) => void = ignore) {
  const notify = usePhoneNotice()
  return useCallback(
    async (item: FeedbackItem, answer: Answer, edit?: Edit) => {
      const settle = (mine: Mine) => {
        onMine(mine)
        announceChange()
      }
      const undo = () =>
        decide(item, 'restore').then(settle, () => {
          haptic('wrong')
          notify({ tone: 'risk', text: t.waiting.failed })
        })
      settle(await decide(item, answer, edit))
      haptic('done')
      const name = firstName(item.receiver.name)
      notify(
        answer === 'confirm'
          ? { tone: 'ok', text: interpolate(t.waiting.confirmed, { name }) }
          : {
              tone: 'ok',
              text: interpolate(t.waiting.refused, { name }),
              action: { label: t.waiting.undo, run: () => void undo() },
            },
      )
    },
    [notify, onMine],
  )
}
