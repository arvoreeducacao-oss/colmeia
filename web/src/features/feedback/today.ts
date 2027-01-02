import { useResource } from '../../api/use-resource.js'
import { type AskEntry, readItems, type TodayEntry, type TodayItem } from '../../app/phone-entries.js'
import { plural } from '../../i18n/format.js'
import { ChatCircleTextIcon } from '../../ui/icons.js'
import { loadWaiting } from './api.js'
import { feedbackRoute, startRoutes } from './feedback-routes.js'
import { feedbackMessages } from './messages.js'

const t = feedbackMessages.today

export function feedbackItems({ count }: { count: number }): TodayItem[] {
  if (count === 0) return []
  const title = plural(count, feedbackMessages.waiting.mixed)
  return [
    {
      id: 'feedback',
      title,
      detail: t.detail,
      to: feedbackRoute,
      lead: { topic: t.topic, tone: 'warn', title, text: t.detail, action: t.action },
    },
  ]
}

export const feedbackToday: TodayEntry = {
  id: 'feedback',
  section: 'own',
  order: 2,
  useItems: () => readItems(useResource(loadWaiting, { live: true }), feedbackItems),
}

export const askFeedback: AskEntry = {
  id: 'feedback',
  order: 4,
  icon: ChatCircleTextIcon,
  label: t.ask,
  useTarget: () => ({ to: startRoutes.ask, detail: t.askDetail }),
}
