import { useResource } from '../../api/use-resource.js'
import type { Feature } from '../../app/feature.js'
import { usePhone } from '../../phone/use-phone.js'
import { loadSlackConnection, type SlackConnection, slackHomeRedirect } from './api.js'
import { PhoneSlackPage } from './phone-slack.js'
import { SlackPage } from './slack-page.js'
import './slack.css'

export const connectBadge = (connection: SlackConnection): number | undefined =>
  connection.available && !connection.connected ? 1 : undefined

export function useSlackConnectBadge(): number | undefined {
  const resource = useResource(loadSlackConnection)
  return resource.status === 'ready' ? connectBadge(resource.data) : undefined
}

function OwnSlackPage() {
  return usePhone() ? <PhoneSlackPage /> : <SlackPage />
}

export const feature: Feature = {
  id: 'slack',
  routes: [{ path: 'me/slack', element: <OwnSlackPage /> }],
  nav: [{ slot: 'my_slack', to: '/me/slack', useBadge: useSlackConnectBadge, strongBadge: true }],
  homeRedirect: slackHomeRedirect,
}
