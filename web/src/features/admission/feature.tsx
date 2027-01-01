import { Navigate } from 'react-router'
import { useResource } from '../../api/use-resource.js'
import type { Feature, RouteHandle } from '../../app/feature.js'
import { PhoneOnly } from '../../phone/phone-only.js'
import { usePhone } from '../../phone/use-phone.js'
import { onJourney } from '../../session/session.js'
import { useSession } from '../../session/session-context.js'
import { loadOwnLinks } from '../quick-links/api.js'
import { linksIn } from '../quick-links/own-links.js'
import { canFollowAdmissions } from './access.js'
import { AdmissionPage } from './admission-page.js'
import { AdmissionsPage } from './admissions-page.js'
import { EmailPage } from './email-page.js'
import { JourneyPage } from './journey-page.js'
import { journeyRoute, PhoneCheckinPage, PhoneJourneyPage } from './phone-journey.js'
import { arrivalToday, checkinsToday } from './today.js'
import './admission.css'

function useHasJourney(): boolean {
  const session = useSession()
  const links = useResource(loadOwnLinks)
  return onJourney(session) || (links.status === 'ready' && linksIn(links.data, 'journey').length > 0)
}

function OwnPage() {
  return usePhone() ? <PhoneJourneyPage /> : <JourneyPage />
}

export const feature: Feature = {
  id: 'admission',
  routes: [
    { path: 'admissions', element: <AdmissionsPage /> },
    { path: 'admissions/:requestId', element: <AdmissionPage /> },
    { path: 'admissions/:requestId/emails/:stepKey', element: <EmailPage /> },
    { path: 'me/journey', element: <OwnPage /> },
    {
      path: 'me/journey/checkin/:requestId/:checkinKey',
      handle: { parentOf: () => journeyRoute } satisfies RouteHandle,
      element: (
        <PhoneOnly to={journeyRoute}>
          <PhoneCheckinPage />
        </PhoneOnly>
      ),
    },
    { path: 'me/integration', element: <Navigate to="/me/journey" replace /> },
  ],
  today: [checkinsToday, arrivalToday],
  nav: [
    { slot: 'admissions', to: '/admissions', visible: canFollowAdmissions },
    { slot: 'my_journey', to: '/me/journey', useVisible: useHasJourney },
  ],
}
