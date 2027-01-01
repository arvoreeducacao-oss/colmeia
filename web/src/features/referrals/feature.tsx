import './referrals.css'
import type { Feature, RouteHandle } from '../../app/feature.js'
import { usePhone } from '../../phone/use-phone.js'
import { askReferral } from './ask.js'
import { MyReferralsPage, referralsBase } from './my-referrals-page.js'
import { PhoneReferPage, PhoneReferralsPage } from './phone-referrals.js'

function ReferralsPage() {
  return usePhone() ? <PhoneReferralsPage /> : <MyReferralsPage />
}

function ReferPage() {
  return usePhone() ? <PhoneReferPage /> : <MyReferralsPage />
}

export const feature: Feature = {
  id: 'referrals',
  routes: [
    { path: 'me/referrals', element: <ReferralsPage /> },
    {
      path: 'me/referrals/new',
      handle: { closes: true, parentOf: () => referralsBase } satisfies RouteHandle,
      element: <ReferPage />,
    },
  ],
  ask: [askReferral],
  nav: [{ slot: 'my_referrals', to: '/me/referrals' }],
}
