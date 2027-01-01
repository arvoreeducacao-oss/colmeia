import { useResource } from '../../api/use-resource.js'
import type { Feature } from '../../app/feature.js'
import { TeamRedirect, TeamScope } from '../../app/team-scope.js'
import { plural } from '../../i18n/format.js'
import { usePhone } from '../../phone/use-phone.js'
import { leadsSomeone, type Session } from '../../session/session.js'
import { loadPlans, teamPlansPath } from './api.js'
import { developmentMessages } from './messages.js'
import { MyPlanPage } from './mine-page.js'
import { PhonePlanPage, planParam } from './phone-plan.js'
import { PlanPage } from './plan-page.js'
import { PlansPage } from './plans-page.js'
import './development.css'

const followsAllPlans = (session: Session) => session.roles.includes('people_team')

function useStalledBadge(): number | undefined {
  const resource = useResource(loadPlans)
  if (resource.status !== 'ready') return undefined
  return resource.data.filter((plan) => plan.stalled !== null).length || undefined
}

const loadTeamPlans = (signal: AbortSignal) => loadPlans(signal, 'team')

function useTeamPlansSummary(): string | null | undefined {
  const resource = useResource(loadTeamPlans)
  if (resource.status !== 'ready') return resource.status === 'error' ? null : undefined
  return plural(
    resource.data.filter(({ status }) => status !== 'closed').length,
    developmentMessages.teamSummary,
  )
}

function MinePage() {
  return usePhone() ? <PhonePlanPage /> : <MyPlanPage />
}

export const feature: Feature = {
  id: 'development',
  routes: [
    {
      path: 'development',
      element: (
        <TeamRedirect stay={followsAllPlans} to={teamPlansPath}>
          <PlansPage />
        </TeamRedirect>
      ),
    },
    { path: 'development/plans/:planId', element: <PlanPage /> },
    { path: 'me/development', element: <MinePage /> },
    {
      path: 'me/team/development',
      element: (
        <TeamScope>
          <PlansPage />
        </TeamScope>
      ),
    },
    {
      path: 'me/team/development/plans/:planId',
      element: (
        <TeamScope>
          <PlanPage />
        </TeamScope>
      ),
    },
  ],
  nav: [
    { slot: 'development', to: '/development', visible: followsAllPlans, useBadge: useStalledBadge },
    { slot: 'team_development', to: teamPlansPath, visible: leadsSomeone, useSummary: useTeamPlansSummary },
    { slot: 'my_development', to: '/me/development', opens: planParam },
  ],
}
