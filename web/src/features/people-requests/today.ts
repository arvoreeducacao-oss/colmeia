import { useResource } from '../../api/use-resource.js'
import { type AskEntry, readItems, type TodayEntry, type TodayItem } from '../../app/phone-entries.js'
import { interpolate } from '../../i18n/format.js'
import { InboxIcon } from '../../ui/bar-icons.js'
import { loadPeopleRequests, type PeopleRequests } from './api.js'
import { peopleRequestsMessages } from './messages.js'
import { waitingOnYou } from './people-requests-page.js'

const t = peopleRequestsMessages.today
const route = '/me/requests'

export function peopleRequestItems({ requests }: PeopleRequests): TodayItem[] {
  return waitingOnYou(requests).map(({ id, title }) => ({
    id: `request-${id}`,
    title,
    detail: interpolate(t.detail, { id }),
    to: route,
    lead: {
      topic: t.topic,
      tone: 'warn',
      title,
      text: interpolate(t.text, { id }),
      action: t.action,
    },
  }))
}

export const peopleRequestsToday: TodayEntry = {
  id: 'people-requests',
  section: 'own',
  order: 3,
  useItems: () => readItems(useResource(loadPeopleRequests, { live: true }), peopleRequestItems),
}

export const askPeopleTeam: AskEntry = {
  id: 'people-requests',
  order: 3,
  icon: InboxIcon,
  label: t.ask,
  useTarget: () => {
    const resource = useResource(loadPeopleRequests)
    if (resource.status === 'loading') return 'loading'
    if (resource.status === 'error') return { to: route }
    const { board } = resource.data
    return board ? { href: board.newRequestUrl, detail: t.askDetail } : null
  },
}
