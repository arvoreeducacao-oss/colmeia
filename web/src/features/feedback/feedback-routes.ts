import type { StartMode } from './start-dialog.js'
import type { Tab } from './view.js'

export const feedbackRoute = '/me/feedback'
export const startRoutes: Record<StartMode, string> = {
  ask: `${feedbackRoute}/ask`,
  offer: `${feedbackRoute}/give`,
}
export const itemRoute = (id: string, tab?: Tab) => `${feedbackRoute}/${id}${tab ? `?in=${tab}` : ''}`
export const adjustRoute = (id: string) => `${feedbackRoute}/${id}/adjust`
