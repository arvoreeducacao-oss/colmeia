import type { Feature } from '../../app/feature.js'
import { usePhone } from '../../phone/use-phone.js'
import { MemoryPage } from './memory-page.js'
import { PhoneMemoryPage } from './phone-memory.js'
import './memory.css'

function OwnMemoryPage() {
  return usePhone() ? <PhoneMemoryPage /> : <MemoryPage />
}

export const feature: Feature = {
  id: 'memory',
  routes: [{ path: 'me/memory', element: <OwnMemoryPage /> }],
  nav: [{ slot: 'my_memory', to: '/me/memory' }],
}
