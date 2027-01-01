import type { Feature, RouteHandle } from '../../app/feature.js'
import { TeamRedirect, TeamScope } from '../../app/team-scope.js'
import { usePhone } from '../../phone/use-phone.js'
import { canFollowReviews } from '../reviews/feature.js'
import { PastFeedbackPage, PastReviewPage, PastSurveyPage } from './detail-pages.js'
import { PastReviewsPage } from './history-page.js'
import { areas } from './parts.js'
import {
  PhoneHistoryPage,
  PhonePastFeedbackPage,
  PhonePastReviewPage,
  PhoneTeamHistoryPage,
} from './phone-history.js'
import './past-reviews.css'
import './phone-history.css'

const own = areas.mine.path

function OwnHistoryPage() {
  return usePhone() ? <PhoneHistoryPage /> : <PastReviewsPage area="mine" />
}

function OwnReviewPage() {
  return usePhone() ? <PhonePastReviewPage area="mine" /> : <PastReviewPage area="mine" />
}

function OwnFeedbackPage() {
  return usePhone() ? <PhonePastFeedbackPage /> : <PastFeedbackPage area="mine" />
}

function TeamHistoryPage() {
  return usePhone() ? <PhoneTeamHistoryPage /> : <PastReviewsPage area="team" />
}

function TeamReviewPage() {
  return usePhone() ? <PhonePastReviewPage area="team" /> : <PastReviewPage area="team" />
}

export const feature: Feature = {
  id: 'past-reviews',
  routes: [
    {
      path: 'reviews/history',
      element: (
        <TeamRedirect stay={canFollowReviews} to={own}>
          <PastReviewsPage area="all" />
        </TeamRedirect>
      ),
    },
    {
      path: 'reviews/history/reviews/:id',
      element: (
        <TeamRedirect stay={canFollowReviews} to={`${own}/reviews/:id`}>
          <PastReviewPage area="all" />
        </TeamRedirect>
      ),
    },
    {
      path: 'reviews/history/feedbacks/:id',
      element: (
        <TeamRedirect stay={canFollowReviews} to={`${own}/feedbacks/:id`}>
          <PastFeedbackPage area="all" />
        </TeamRedirect>
      ),
    },
    {
      path: 'reviews/history/surveys/:id',
      element: (
        <TeamRedirect stay={canFollowReviews} to={own}>
          <PastSurveyPage area="all" />
        </TeamRedirect>
      ),
    },
    { path: 'me/reviews/history', element: <OwnHistoryPage /> },
    { path: 'me/reviews/history/reviews/:id', element: <OwnReviewPage /> },
    { path: 'me/reviews/history/feedbacks/:id', element: <OwnFeedbackPage /> },
    {
      path: 'me/team/reviews/history',
      element: (
        <TeamScope>
          <TeamHistoryPage />
        </TeamScope>
      ),
    },
    {
      path: 'me/team/reviews/history/reviews/:id',
      handle: { parentOf: () => areas.team.path } satisfies RouteHandle,
      element: (
        <TeamScope>
          <TeamReviewPage />
        </TeamScope>
      ),
    },
  ],
}
