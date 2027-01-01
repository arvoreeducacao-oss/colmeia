import './people.css'
import './phone-own-data.css'
import './phone-person.css'
import './phone-team.css'
import type { ReactNode } from 'react'
import { useParams } from 'react-router'
import type { Feature, RouteHandle } from '../../app/feature.js'
import { PhoneOnly } from '../../phone/phone-only.js'
import { usePhone } from '../../phone/use-phone.js'
import { leadsSomeone } from '../../session/session.js'
import { MyTeamPage } from './my-team-page.js'
import { contactRoute, educationRoute, ownTabRoute } from './own-data.js'
import { PeoplePage } from './people-page.js'
import { MyDataPage, PersonPage } from './person-page.js'
import { PhoneOffboardingPage } from './phone-offboarding.js'
import { PhoneOwnDataPage } from './phone-own-data.js'
import { PhoneContactPage, PhoneEducationPage } from './phone-own-data-forms.js'
import { PhoneMemberPage } from './phone-person.js'
import { PhoneProposePage } from './phone-propose.js'
import { PhoneTeamPage } from './phone-team.js'
import { usePosition } from './position.js'
import { changeRoute, offboardingRoute, teamRoute } from './team-routes.js'

function MemberPage() {
  const { personId = '' } = useParams()
  return (
    <PhoneOnly to={`/people/${personId}`}>
      <PhoneMemberPage key={personId} personId={personId} />
    </PhoneOnly>
  )
}

function TeamPage() {
  return usePhone() ? <PhoneTeamPage /> : <MyTeamPage />
}

function OwnDataPage() {
  return usePhone() ? <PhoneOwnDataPage /> : <MyDataPage />
}

const ownForm = (route: string, page: ReactNode) => ({
  path: route.slice(1),
  handle: { closes: true } satisfies RouteHandle,
  element: <PhoneOnly to={ownTabRoute('data')}>{page}</PhoneOnly>,
})

export const feature: Feature = {
  id: 'people',
  routes: [
    { path: 'people', element: <PeoplePage /> },
    { path: 'people/:personId', element: <PersonPage /> },
    { path: 'me/team', element: <TeamPage /> },
    { path: 'me/team/people/:personId', element: <MemberPage /> },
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
    { path: 'me/data', element: <OwnDataPage /> },
    ownForm(contactRoute, <PhoneContactPage />),
    ownForm(educationRoute, <PhoneEducationPage />),
  ],
  usePosition,
  nav: [
    { slot: 'people', to: '/people' },
    { slot: 'my_data', to: '/me/data' },
    { slot: 'my_team', to: '/me/team', visible: leadsSomeone },
  ],
}
