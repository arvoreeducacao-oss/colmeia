import { useResource } from '../../api/use-resource.js'
import type { Feature } from '../../app/feature.js'
import { usePhone } from '../../phone/use-phone.js'
import { loadPolicyBoard, loadReadable, managesPolicies } from './api.js'
import { askPolicy } from './ask.js'
import { PoliciesBoardPage } from './board-page.js'
import { NewPolicyPage, PolicyEditorPage } from './editor-page.js'
import { MyPoliciesPage } from './mine-page.js'
import { PhonePoliciesPage, policyParams } from './phone-policies.js'
import './policies.css'
import './phone-policies.css'

function useWaitingBadge(): number | undefined {
  const resource = useResource(loadPolicyBoard)
  if (resource.status !== 'ready') return undefined
  const { notices, suggestions } = resource.data
  return notices.filter((notice) => notice.status === 'proposed').length + suggestions.length || undefined
}

function useHasPolicies(): boolean {
  const resource = useResource(loadReadable)
  return resource.status === 'ready' && resource.data.length > 0
}

function OwnPoliciesPage() {
  return usePhone() ? <PhonePoliciesPage /> : <MyPoliciesPage />
}

export const feature: Feature = {
  id: 'policies',
  routes: [
    { path: 'policies', element: <PoliciesBoardPage /> },
    { path: 'policies/new', element: <NewPolicyPage /> },
    { path: 'policies/:policyId', element: <PolicyEditorPage /> },
    { path: 'me/policies', element: <OwnPoliciesPage /> },
  ],
  ask: [askPolicy],
  nav: [
    { slot: 'policies', to: '/policies', visible: managesPolicies, useBadge: useWaitingBadge },
    { slot: 'my_policies', to: '/me/policies', useVisible: useHasPolicies, opens: policyParams },
  ],
}
