import { useResource } from '../../api/use-resource.js'
import type { Feature, RouteHandle } from '../../app/feature.js'
import { followRoute, publicPages, tellRoute } from '../../app/no-trace.js'
import { hasPeopleOpsAccess, type Session } from '../../session/session.js'
import { loadReports } from './api.js'
import { FollowPage } from './follow-page.js'
import { InboxPage } from './inbox-page.js'
import { inboxRoute, recoverOpening } from './listening-routes.js'
import { listeningMessages } from './messages.js'
import { RecipientsPage } from './recipients-page.js'
import { RecoveryPage, RecoverySetupPage } from './recovery-pages.js'
import { ReportPage } from './report-page.js'
import { TellPage } from './tell-page.js'
import { LeaveTo, PhoneOrPublicPage } from './tell-routes.js'
import { needsAnswer } from './view.js'
import './listening.css'
import './vault.css'

export const receivesReports = (session: Session) => session.roles.includes('listening_recipient')

function useReportsToAnswer(): number | undefined {
  const resource = useResource(loadReports)
  if (resource.status !== 'ready') return undefined
  return resource.data.filter(needsAnswer).length
}

const quietly = (quietTitle: string): RouteHandle => ({ quietTitle })

export const feature: Feature = {
  id: 'listening',
  routes: [
    { path: 'listening', element: <InboxPage />, handle: quietly(listeningMessages.inbox.title) },
    {
      path: 'listening/reports/:reportId',
      element: <ReportPage />,
      handle: quietly(listeningMessages.report.untitled),
    },
    {
      path: 'listening/recovery',
      element: <RecoveryPage />,
      handle: quietly(listeningMessages.recovery.title),
    },
    {
      path: 'listening/recovery/setup',
      element: <RecoverySetupPage />,
      handle: quietly(listeningMessages.phone.recovery.setupTitle),
    },
    { path: 'settings/listening', element: <RecipientsPage /> },
  ],
  publicRoutes: [
    {
      path: tellRoute,
      element: (
        <PhoneOrPublicPage path={publicPages['/listening/new']}>
          <TellPage />
        </PhoneOrPublicPage>
      ),
    },
    {
      path: followRoute,
      element: (
        <PhoneOrPublicPage path={publicPages['/listening/follow']}>
          <FollowPage />
        </PhoneOrPublicPage>
      ),
    },
    ...Object.entries(publicPages).map(([path, page]) => ({ path, element: <LeaveTo path={page} /> })),
  ],
  nav: [
    {
      slot: 'listening',
      to: inboxRoute,
      visible: (session) => receivesReports(session) && hasPeopleOpsAccess(session),
      useBadge: useReportsToAnswer,
      quiet: true,
      opens: recoverOpening,
    },
    {
      slot: 'my_listening',
      to: inboxRoute,
      visible: (session) => receivesReports(session) && !hasPeopleOpsAccess(session),
      useBadge: useReportsToAnswer,
      quiet: true,
      opens: recoverOpening,
    },
  ],
}
