import { useCallback } from 'react'
import { useSearchParams } from 'react-router'
import { useResource } from '../../api/use-resource.js'
import { haptic } from '../../phone/app-bridge.js'
import { usePhoneNotice } from '../../phone/frame.js'
import { useGoBack } from '../../phone/go-back.js'
import { PhoneTrouble } from '../../phone/trouble.js'
import { useSession } from '../../session/session-context.js'
import { PageHeader } from '../../shell/page-header.js'
import { loadPromotions } from '../promotions/api.js'
import { messages as promotionMessages } from '../promotions/messages.js'
import { ProposeForm } from '../promotions/propose-dialog.js'
import { loadMyTeam } from './load.js'
import { messages } from './messages.js'
import { phoneTeamMessages } from './phone-messages.js'
import { FormBones } from './phone-team-form.js'
import { presentMembers } from './phone-team-state.js'
import { teamRoute } from './team-routes.js'

const t = phoneTeamMessages.change

export function PhoneProposePage() {
  const session = useSession()
  const notify = usePhoneNotice()
  const goBack = useGoBack(teamRoute)
  const load = useCallback(
    (signal: AbortSignal) => Promise.all([loadMyTeam(session, signal), loadPromotions(signal)]),
    [session],
  )
  const resource = useResource(load)
  const [params] = useSearchParams()
  const asked = params.get('person')
  return (
    <>
      <PageHeader title={promotionMessages.propose.title} />
      <p className="phn-form-lead">{t.lead}</p>
      {resource.status === 'loading' ? <FormBones loading={t.loading} /> : null}
      {resource.status === 'error' ? (
        <PhoneTrouble {...messages.myTeam.error} onRetry={() => resource.retry?.()} />
      ) : null}
      {resource.status === 'ready' ? (
        <ProposeForm
          onPage
          people={presentMembers(resource.data[0])}
          chosenId={presentMembers(resource.data[0]).find(({ id }) => id === asked)?.id}
          requests={resource.data[1].requests}
          onOpened={() => {
            haptic('done')
            notify({ text: t.sent, tone: 'ok' })
            goBack()
          }}
        />
      ) : null}
    </>
  )
}
