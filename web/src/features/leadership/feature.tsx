import type { Feature, RouteHandle } from '../../app/feature.js'
import { usePhone } from '../../phone/use-phone.js'
import { leadsSomeone, type Session } from '../../session/session.js'
import { ConversationPage, MyConversationsPage } from './conversations-page.js'
import { LeaderPage, MyLeadershipPage } from './leader-page.js'
import { LeadersPage } from './leaders-page.js'
import { PhoneConversationPage, PhoneConversationsPage } from './phone-conversations.js'
import { PhoneLeadershipPage, sourcesParam } from './phone-leadership.js'
import { RubricPage } from './rubric-page.js'
import { useTeamTalksSummary } from './team-summary.js'
import './leadership.css'

export const followsLeaders = (session: Session) => session.roles.includes('people_team')

function MinePage() {
  return usePhone() ? <PhoneConversationsPage /> : <MyConversationsPage />
}

function LedPage() {
  return usePhone() ? <PhoneLeadershipPage /> : <MyLeadershipPage />
}

function OnePage() {
  return usePhone() ? <PhoneConversationPage /> : <ConversationPage />
}

export const feature: Feature = {
  id: 'leadership',
  routes: [
    { path: 'leadership', element: <LeadersPage /> },
    { path: 'leadership/rubric', element: <RubricPage /> },
    { path: 'leadership/:leaderId', element: <LeaderPage /> },
    { path: 'me/leadership', element: <LedPage /> },
    { path: 'me/conversations', element: <MinePage /> },
    {
      path: 'me/conversations/:conversationId',
      handle: { parentOf: () => '/me/conversations' } satisfies RouteHandle,
      element: <OnePage />,
    },
  ],
  nav: [
    { slot: 'leadership', to: '/leadership', visible: followsLeaders },
    {
      slot: 'team_leadership',
      to: '/me/leadership',
      visible: leadsSomeone,
      opens: sourcesParam,
      useSummary: useTeamTalksSummary,
    },
    { slot: 'my_conversations', to: '/me/conversations' },
  ],
}
