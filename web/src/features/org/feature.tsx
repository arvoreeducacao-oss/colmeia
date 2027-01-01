import './org.css'
import './office.css'
import './plan-editor.css'
import './phone-office.css'
import type { ReactNode } from 'react'
import { useParams } from 'react-router'
import type { Feature, RouteHandle } from '../../app/feature.js'
import { PhoneOnly } from '../../phone/phone-only.js'
import { usePhone } from '../../phone/use-phone.js'
import { MyOfficePage, OfficePage } from './office-page.js'
import { type OfficeSheet, officeRoute, sheetPath } from './office-sheet.js'
import { OrgChartPage } from './org-chart-page.js'
import { PhoneChangeBookingPage, PhoneNewBookingPage } from './phone-booking-page.js'
import { PhoneOfficePage } from './phone-office.js'
import { phoneOfficeMessages } from './phone-office-messages.js'
import { PhoneOfficeSearchPage } from './phone-office-search.js'
import { PlanEditorPage } from './plan-editor-page.js'
import { askRoom, officeToday } from './today.js'

function OwnOffice() {
  return usePhone() ? <PhoneOfficePage /> : <MyOfficePage />
}

function InOffice({ sheet, children }: { sheet?: OfficeSheet['kind']; children: ReactNode }) {
  const { roomId = '' } = useParams()
  return <PhoneOnly to={sheet ? sheetPath({ kind: sheet, id: roomId }) : officeRoute}>{children}</PhoneOnly>
}

export const feature: Feature = {
  id: 'org',
  routes: [
    { path: 'org-chart', element: <OrgChartPage /> },
    { path: 'office', element: <OfficePage /> },
    { path: 'office/plan', element: <PlanEditorPage /> },
    { path: 'me/office', element: <OwnOffice /> },
    {
      path: 'me/office/search',
      element: (
        <InOffice>
          <PhoneOfficeSearchPage />
        </InOffice>
      ),
    },
    {
      path: 'me/office/rooms/:roomId/new',
      handle: { closes: true } satisfies RouteHandle,
      element: (
        <InOffice sheet="room">
          <PhoneNewBookingPage />
        </InOffice>
      ),
    },
    {
      path: 'me/office/bookings/:bookingId/edit',
      handle: { closes: true } satisfies RouteHandle,
      element: (
        <InOffice>
          <PhoneChangeBookingPage />
        </InOffice>
      ),
    },
  ],
  today: [officeToday],
  ask: [askRoom],
  nav: [
    { slot: 'org_chart', to: '/org-chart' },
    { slot: 'office', to: '/office' },
    {
      slot: 'my_office',
      to: officeRoute,
      find: { to: `${officeRoute}/search`, label: phoneOfficeMessages.find.title },
    },
  ],
}
