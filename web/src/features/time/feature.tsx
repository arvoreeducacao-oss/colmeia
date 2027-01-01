import { useCallback } from 'react'
import { useResource } from '../../api/use-resource.js'
import type { Feature } from '../../app/feature.js'
import { plural } from '../../i18n/format.js'
import { leadsSomeone, usesTimeClock } from '../../session/session.js'
import { AdjustmentsPage } from './adjustments-page.js'
import { loadBoard } from './api.js'
import { ClockSettingsPage } from './clock-settings-page.js'
import { seesCompanyClock } from './clock-view.js'
import { CompanyClockPage } from './company-clock-page.js'
import { MonthMirrorPage } from './month-mirror.js'
import { MyTimeOffPage, TeamTimeOffPage } from './my-time-off-page.js'
import { canSeeCompanyBoard, PeopleTimeOffPage } from './people-time-off-page.js'
import { phoneTimeOffMessages } from './phone-messages.js'
import { TeamCalendarPage } from './phone-team-calendar.js'
import { requestParam, teamTimeOffRoute } from './team-routes.js'
import { TimeClockPage } from './time-clock-page.js'
import { askTimeOff, teamRequestsToday } from './today.js'
import './time.css'
import './today-request.css'
import './phone-time-off.css'

function useTeamTimeOffBadge(): number | undefined {
  const load = useCallback((signal: AbortSignal) => loadBoard({ scope: 'mine' })(signal), [])
  const resource = useResource(load)
  if (resource.status !== 'ready') return undefined
  return resource.data.stats.pendingToDecide || undefined
}

function useTeamTimeOffSummary(): string | null | undefined {
  const load = useCallback((signal: AbortSignal) => loadBoard({ scope: 'mine' })(signal), [])
  const resource = useResource(load)
  if (resource.status !== 'ready') return resource.status === 'error' ? null : undefined
  return plural(resource.data.stats.pendingToDecide, phoneTimeOffMessages.team.summary)
}

export const feature: Feature = {
  id: 'time',
  routes: [
    { path: 'me/time-clock', element: <TimeClockPage /> },
    { path: 'me/time-clock/month', element: <MonthMirrorPage /> },
    { path: 'me/time-off', element: <MyTimeOffPage /> },
    { path: 'me/time-off/calendar', element: <TeamCalendarPage /> },
    { path: 'me/team/time-off', element: <TeamTimeOffPage /> },
    { path: 'time-off', element: <PeopleTimeOffPage /> },
    { path: 'time-clock', element: <CompanyClockPage /> },
    { path: 'time-clock/people/:personId', element: <MonthMirrorPage /> },
    { path: 'time-clock/adjustments', element: <AdjustmentsPage /> },
    { path: 'settings/time-clock', element: <ClockSettingsPage /> },
  ],
  today: [teamRequestsToday],
  ask: [askTimeOff],
  nav: [
    { slot: 'time_off', to: '/time-off', visible: canSeeCompanyBoard },
    { slot: 'company_time_clock', to: '/time-clock', visible: seesCompanyClock },
    { slot: 'time_clock', to: '/me/time-clock', visible: usesTimeClock },
    { slot: 'my_time_off', to: '/me/time-off' },
    {
      slot: 'team_time_off',
      to: teamTimeOffRoute,
      visible: leadsSomeone,
      opens: requestParam,
      useBadge: useTeamTimeOffBadge,
      useSummary: useTeamTimeOffSummary,
    },
  ],
}
