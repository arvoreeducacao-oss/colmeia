import './recruiting.css'
import { useCallback } from 'react'
import type { Feature, RouteHandle } from '../../app/feature.js'
import { plural } from '../../i18n/format.js'
import { usePhone } from '../../phone/use-phone.js'
import { followsHiring, leadsSomeone } from '../../session/session.js'
import { openingRoute, seeParam } from './application-model.js'
import { ApplicationPage } from './application-page.js'
import { askOpening } from './ask-opening.js'
import { AssessmentsPage } from './assessments-page.js'
import { CallBoardPage } from './call-board-page.js'
import { CallExercisesPage } from './call-exercises-page.js'
import { CallPlanPage } from './call-plan-page.js'
import { ChallengePage } from './challenge-page.js'
import { ChallengesPage } from './challenges-page.js'
import { CodingEnvironmentPage } from './coding-environment-page.js'
import { CodingInvitePage } from './coding-invite-page.js'
import { CodingOverviewPage } from './coding-overview-page.js'
import { CodingPage } from './coding-page.js'
import { CodingSessionsPage } from './coding-sessions-page.js'
import { FeedbackReviewPage } from './feedback-review.js'
import { SettingsPage } from './guidance.js'
import { InboxPage, useWaitingConversationsBadge } from './inbox-page.js'
import { LiveRoomPage } from './live-room-page.js'
import { mailboxHomeRedirect } from './mailbox.js'
import { messages } from './messages.js'
import { MyOpeningPage, MyOpeningsPage } from './my-openings-page.js'
import { OpeningPage } from './opening-page.js'
import { OpeningRequestPage } from './opening-request.js'
import { OpeningTextPage } from './opening-text-page.js'
import { OpeningsPage } from './openings-page.js'
import { PhoneApplicationPage } from './phone-application.js'
import { PhoneAskOpeningPage } from './phone-ask-opening.js'
import { PhoneOpeningPage } from './phone-opening.js'
import { openingsRoute, PhoneOpeningsPage } from './phone-openings.js'
import { PrepKitPage } from './prep-kit-page.js'
import { useRecruiting } from './recruiting-context.js'
import { RejectionsPage } from './rejections-page.js'
import { SalesCallPage } from './sales-call-page.js'
import { ScenariosPage } from './scenarios-page.js'
import { SetupPage } from './setup-page.js'
import { SharePage } from './share-page.js'
import { TalentPoolPage } from './talent-pool-page.js'
import { useLoader } from './use-loader.js'
import { WritingLibraryPage } from './writing-library-page.js'

function useNewReadingsBadge(): number | undefined {
  const { client } = useRecruiting()
  const load = useCallback(() => client.listMine(), [client])
  const { state } = useLoader(load)
  return state.status === 'ready' && state.data.newReadings > 0 ? state.data.newReadings : undefined
}

function useMyOpeningsSummary(): string | null | undefined {
  const { client } = useRecruiting()
  const load = useCallback(() => client.listMine(), [client])
  const { state } = useLoader(load)
  if (state.status !== 'ready') return state.status === 'error' ? null : undefined
  const { newReadings, openings } = state.data
  if (newReadings > 0) return plural(newReadings, messages.teamSummary.readings)
  return plural(openings.filter(({ status }) => status === 'open').length, messages.teamSummary.open)
}

function useOpenOpeningsBadge(): number | undefined {
  const { client } = useRecruiting()
  const load = useCallback(() => client.listOpenings('open'), [client])
  const { state } = useLoader(load)
  return state.status === 'ready' ? state.data.counts.open : undefined
}

function OwnOpenings() {
  return usePhone() ? <PhoneOpeningsPage /> : <MyOpeningsPage />
}

function OwnOpening() {
  return usePhone() ? <PhoneOpeningPage /> : <MyOpeningPage />
}

function OwnApplication() {
  return usePhone() ? <PhoneApplicationPage /> : <ApplicationPage mine />
}

function AskOpening() {
  return usePhone() ? <PhoneAskOpeningPage /> : <OpeningRequestPage back={openingsRoute} />
}

export const feature: Feature = {
  id: 'recruiting',
  routes: [
    { path: 'conversations', element: <InboxPage /> },
    { path: 'openings', element: <OpeningsPage /> },
    { path: 'openings/new', element: <OpeningRequestPage /> },
    { path: 'openings/settings', element: <SettingsPage /> },
    { path: 'openings/talent-pool', element: <TalentPoolPage /> },
    { path: 'openings/:openingId', element: <OpeningPage /> },
    { path: 'openings/:openingId/text', element: <OpeningTextPage /> },
    { path: 'openings/:openingId/share', element: <SharePage /> },
    { path: 'openings/:openingId/setup', element: <SetupPage /> },
    { path: 'openings/:openingId/rejections', element: <RejectionsPage /> },
    { path: 'openings/:openingId/rejections/review', element: <FeedbackReviewPage /> },
    { path: 'openings/:openingId/applications/:applicationId', element: <ApplicationPage /> },
    {
      path: 'openings/:openingId/applications/:applicationId/calls/:trialId',
      element: <SalesCallPage />,
    },
    {
      path: 'openings/:openingId/applications/:applicationId/coding/:trialId',
      element: <CodingPage />,
    },
    { path: 'me/openings', element: <OwnOpenings /> },
    { path: 'me/openings/new', element: <AskOpening /> },
    { path: 'me/openings/:openingId', element: <OwnOpening /> },
    {
      path: 'me/openings/:openingId/applications/:applicationId',
      handle: { parentOf: ({ openingId = '' }) => openingRoute(openingId) } satisfies RouteHandle,
      element: <OwnApplication />,
    },
    {
      path: 'me/openings/:openingId/applications/:applicationId/calls/:trialId',
      element: <SalesCallPage mine />,
    },
    {
      path: 'me/openings/:openingId/applications/:applicationId/coding/:trialId',
      element: <CodingPage mine />,
    },
    { path: 'assessments', element: <AssessmentsPage /> },
    { path: 'assessments/sales-call', element: <CallBoardPage /> },
    { path: 'assessments/sales-call/plan', element: <CallPlanPage /> },
    { path: 'assessments/sales-call/exercises', element: <CallExercisesPage /> },
    { path: 'assessments/sales-call/scenarios', element: <ScenariosPage /> },
    { path: 'assessments/writing', element: <WritingLibraryPage /> },
    { path: 'assessments/coding', element: <CodingOverviewPage /> },
    { path: 'assessments/coding/invite', element: <CodingInvitePage /> },
    { path: 'assessments/coding/sessions', element: <CodingSessionsPage /> },
    { path: 'assessments/coding/challenges', element: <ChallengesPage /> },
    { path: 'assessments/coding/challenges/:challengeId', element: <ChallengePage /> },
    { path: 'assessments/coding/live/:sessionId', element: <LiveRoomPage /> },
    { path: 'assessments/coding/prep', element: <PrepKitPage /> },
    { path: 'assessments/coding/environment', element: <CodingEnvironmentPage /> },
  ],
  ask: [askOpening],
  nav: [
    {
      slot: 'conversations',
      to: '/conversations',
      visible: followsHiring,
      useBadge: useWaitingConversationsBadge,
    },
    { slot: 'openings', to: '/openings', useBadge: useOpenOpeningsBadge },
    { slot: 'assessments', to: '/assessments' },
    {
      slot: 'team_openings',
      to: '/me/openings',
      opens: seeParam,
      visible: leadsSomeone,
      useBadge: useNewReadingsBadge,
      useSummary: useMyOpeningsSummary,
    },
  ],
  homeRedirect: mailboxHomeRedirect,
}
