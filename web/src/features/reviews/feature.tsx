import { useCallback } from 'react'
import { useParams } from 'react-router'
import { useResource } from '../../api/use-resource.js'
import type { Feature } from '../../app/feature.js'
import { TeamRedirect, TeamScope } from '../../app/team-scope.js'
import { plural } from '../../i18n/format.js'
import { PhoneOnly } from '../../phone/phone-only.js'
import { usePhone } from '../../phone/use-phone.js'
import { leadsSomeone, type Session } from '../../session/session.js'
import { useSession } from '../../session/session-context.js'
import { memberRoute } from '../people/team-routes.js'
import { loadReviewsToSign, teamCyclesPath } from './performance-api.js'
import { CyclePage } from './performance-cycle-page.js'
import { CycleFormPage, CyclesPage } from './performance-cycles-page.js'
import { performanceMessages } from './performance-messages.js'
import { MyReviewsPage } from './performance-mine-page.js'
import { PhoneTrialPage } from './phone-probation.js'
import { PhoneClosedReviewPage, PhoneReviewsPage } from './phone-reviews.js'
import { PhoneSelfReviewPage } from './phone-self-review.js'
import { PhoneCyclePage, PhoneCyclesPage } from './phone-team-reviews.js'
import { loadProbationList } from './probation-api.js'
import { ProbationPage } from './probation-page.js'
import { ProbationQuestionsPage } from './probation-questions.js'
import { closedRoute, myReviewsRoute, partParam, reviewParam, selfRoute } from './review-routes.js'
import { SelfReviewNotice } from './self-review-notice.js'
import { useSelfReviewBadge } from './self-review-pending.js'
import { probationToday, reviewsToSignToday, selfReviewToday } from './today.js'
import './performance.css'
import './phone-probation.css'
import './phone-reviews.css'
import './reviews.css'

export const canFollowReviews = (session: Session) => session.roles.includes('people_team')

function useWaitingDecisionBadge(): number | undefined {
  const session = useSession()
  const load = useCallback((signal: AbortSignal) => loadProbationList('open', session)(signal), [session])
  const resource = useResource(load)
  if (resource.status !== 'ready') return undefined
  return resource.data.filter((period) => period.waitingDecision).length
}

function useReviewsToSignBadge(): number | undefined {
  const resource = useResource(loadReviewsToSign, { live: true })
  if (resource.status !== 'ready') return undefined
  return resource.data.length
}

function useReviewsToSignSummary(): string | null | undefined {
  const resource = useResource(loadReviewsToSign)
  if (resource.status !== 'ready') return resource.status === 'error' ? null : undefined
  return plural(resource.data.length, performanceMessages.teamSummary)
}

function TrialPage() {
  const { personId = '' } = useParams()
  return (
    <PhoneOnly to={`/people/${personId}`}>
      <PhoneTrialPage key={personId} personId={personId} />
    </PhoneOnly>
  )
}

function MinePage() {
  return usePhone() ? <PhoneReviewsPage /> : <MyReviewsPage />
}

function TeamCyclesPage() {
  return usePhone() ? <PhoneCyclesPage /> : <CyclesPage />
}

function TeamCyclePage() {
  return usePhone() ? <PhoneCyclePage /> : <CyclePage />
}

export const feature: Feature = {
  id: 'reviews',
  homeNotice: SelfReviewNotice,
  today: [selfReviewToday, reviewsToSignToday, probationToday],
  routes: [
    { path: 'probation', element: <ProbationPage /> },
    { path: 'probation/questions', element: <ProbationQuestionsPage /> },
    {
      path: 'reviews/cycles',
      element: (
        <TeamRedirect stay={canFollowReviews} to={teamCyclesPath}>
          <CyclesPage />
        </TeamRedirect>
      ),
    },
    { path: 'reviews/cycles/new', element: <CycleFormPage /> },
    {
      path: 'reviews/cycles/:cycleId',
      element: (
        <TeamRedirect stay={canFollowReviews} to={`${teamCyclesPath}/:cycleId`}>
          <CyclePage />
        </TeamRedirect>
      ),
    },
    { path: 'reviews/cycles/:cycleId/edit', element: <CycleFormPage /> },
    { path: myReviewsRoute.slice(1), element: <MinePage /> },
    {
      path: selfRoute(':reviewId').slice(1),
      element: (
        <PhoneOnly to={myReviewsRoute}>
          <PhoneSelfReviewPage />
        </PhoneOnly>
      ),
    },
    {
      path: closedRoute(':reviewId').slice(1),
      element: (
        <PhoneOnly to={myReviewsRoute}>
          <PhoneClosedReviewPage />
        </PhoneOnly>
      ),
    },
    {
      path: 'me/team/people/:personId/probation',
      element: <TrialPage />,
      handle: { parentOf: ({ personId = '' }) => memberRoute(personId) },
    },
    {
      path: 'me/team/reviews',
      element: (
        <TeamScope>
          <TeamCyclesPage />
        </TeamScope>
      ),
    },
    {
      path: 'me/team/reviews/:cycleId',
      element: (
        <TeamScope>
          <TeamCyclePage />
        </TeamScope>
      ),
    },
  ],
  nav: [
    { slot: 'probation', to: '/probation', visible: canFollowReviews, useBadge: useWaitingDecisionBadge },
    { slot: 'performance', to: '/reviews/cycles', also: ['/reviews/history'], visible: canFollowReviews },
    {
      slot: 'team_reviews',
      to: teamCyclesPath,
      visible: leadsSomeone,
      useBadge: useReviewsToSignBadge,
      useSummary: useReviewsToSignSummary,
      opens: reviewParam,
    },
    { slot: 'my_reviews', to: myReviewsRoute, useBadge: useSelfReviewBadge, opens: partParam },
  ],
}
