import type { Feature, RouteHandle } from '../../app/feature.js'
import { PhoneOnly } from '../../phone/phone-only.js'
import { usePhone } from '../../phone/use-phone.js'
import { askExitRoute, exitParent, exitRoute } from './exit-routes.js'
import { OwnExitPage } from './own-exit-page.js'
import { PhoneAskExitPage, PhoneExitPage } from './phone-exit.js'
import './own-exit.css'

const parentOf = () => exitParent

function ExitPage() {
  return usePhone() ? <PhoneExitPage /> : <OwnExitPage />
}

export const feature: Feature = {
  id: 'own-exit',
  routes: [
    { path: exitRoute.slice(1), handle: { parentOf } satisfies RouteHandle, element: <ExitPage /> },
    {
      path: askExitRoute.slice(1),
      handle: { closes: true, parentOf } satisfies RouteHandle,
      element: (
        <PhoneOnly to={exitRoute}>
          <PhoneAskExitPage />
        </PhoneOnly>
      ),
    },
  ],
}
