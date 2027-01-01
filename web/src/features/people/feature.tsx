import './people.css'
import './phone-team.css'
import type { Feature, RouteHandle } from '../../app/feature.js'
import { PhoneOnly } from '../../phone/phone-only.js'
import { usePhone } from '../../phone/use-phone.js'
import { leadsSomeone } from '../../session/session.js'
import { MyTeamPage } from './my-team-page.js'
import { PeoplePage } from './people-page.js'
import { MyDataPage, PersonPage } from './person-page.js'
import { PhoneOffboardingPage } from './phone-offboarding.js'
import { PhoneProposePage } from './phone-propose.js'
import { changeRoute, offboardingRoute, PhoneTeamPage, teamRoute } from './phone-team.js'
import { usePosition } from './position.js'

function TeamPage() {
  return usePhone() ? <PhoneTeamPage /> : <MyTeamPage />
}

export const feature: Feature = {
  id: 'people',
  routes: [
    { path: 'people', element: <PeoplePage /> },
    { path: 'people/:personId', element: <PersonPage /> },
    { path: 'me/team', element: <TeamPage /> },
    {
      path: changeRoute.slice(1),
      handle: { closes: true } satisfies RouteHandle,
      element: (
        <PhoneOnly to={teamRoute}>
          <PhoneProposePage />
        </PhoneOnly>
      ),
    },
    {
      path: offboardingRoute.slice(1),
      handle: { closes: true } satisfies RouteHandle,
      element: (
        <PhoneOnly to={teamRoute}>
          <PhoneOffboardingPage />
        </PhoneOnly>
      ),
    },
    { path: 'me/data', element: <MyDataPage /> },
  ],
  usePosition,
  nav: [
    { slot: 'people', to: '/people' },
    { slot: 'my_data', to: '/me/data' },
    { slot: 'my_team', to: '/me/team', visible: leadsSomeone },
  ],
}
