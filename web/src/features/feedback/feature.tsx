import './feedback.css'
import './phone-feedback.css'
import { useParams } from 'react-router'
import { useResource } from '../../api/use-resource.js'
import type { Feature, RouteHandle } from '../../app/feature.js'
import { PhoneOnly } from '../../phone/phone-only.js'
import { usePhone } from '../../phone/use-phone.js'
import { loadWaiting } from './api.js'
import { FeedbackItemPage } from './feedback-item-page.js'
import { FeedbackPage } from './feedback-page.js'
import { adjustRoute, feedbackRoute, itemRoute, startRoutes } from './feedback-routes.js'
import { PhoneFeedbackPage } from './phone-feedback.js'
import { PhoneAdjustPage, PhoneFeedbackItemPage } from './phone-feedback-item.js'
import { PhoneStartPage } from './phone-feedback-start.js'
import type { StartMode } from './start-dialog.js'
import { askFeedback, feedbackToday } from './today.js'

const closes = { closes: true } satisfies RouteHandle

function ListPage() {
  return usePhone() ? <PhoneFeedbackPage /> : <FeedbackPage />
}

function ItemPage() {
  return usePhone() ? <PhoneFeedbackItemPage /> : <FeedbackItemPage />
}

function AdjustPage() {
  const { feedbackId = '' } = useParams()
  return (
    <PhoneOnly to={itemRoute(feedbackId)}>
      <PhoneAdjustPage key={feedbackId} />
    </PhoneOnly>
  )
}

const startPage = (mode: StartMode) => ({
  path: startRoutes[mode].slice(1),
  handle: closes,
  element: (
    <PhoneOnly to={feedbackRoute}>
      <PhoneStartPage mode={mode} />
    </PhoneOnly>
  ),
})

function useWaitingBadge(): number | undefined {
  const resource = useResource(loadWaiting, { live: true })
  return resource.status === 'ready' ? resource.data.count || undefined : undefined
}

export const feature: Feature = {
  id: 'feedback',
  routes: [
    { path: 'me/feedback', element: <ListPage /> },
    startPage('ask'),
    startPage('offer'),
    { path: 'me/feedback/:feedbackId', element: <ItemPage /> },
    { path: adjustRoute(':feedbackId').slice(1), handle: closes, element: <AdjustPage /> },
  ],
  today: [feedbackToday],
  ask: [askFeedback],
  nav: [{ slot: 'my_feedback', to: '/me/feedback', useBadge: useWaitingBadge, strongBadge: true }],
}
