import { readItems, type TodayEntry, type TodayItem } from '../../app/phone-entries.js'
import { plural } from '../../i18n/format.js'
import { hasPeopleOpsAccess } from '../../session/session.js'
import { useDecisions } from './decide-page.js'
import { countByArea, type Decision, decisionAreas } from './decisions.js'
import { decideMessages } from './messages.js'

const t = decideMessages.today
const mostAreas = 3

function areasOf(decisions: readonly Decision[]): string {
  const counts = countByArea(decisions)
  const names = decisionAreas
    .filter((area) => area !== 'listening' && counts[area] > 0)
    .toSorted((left, right) => counts[right] - counts[left])
    .slice(0, mostAreas)
    .map((area) => decideMessages.areas[area])
  if (names.length === 0) return t.more
  return names.map((name, index) => (index === 0 ? name : name.toLocaleLowerCase('pt-BR'))).join(', ')
}

export function decideItems(decisions: readonly Decision[]): TodayItem[] {
  return [
    {
      id: 'decide',
      title: plural(decisions.length, t.count),
      detail: decisions.length === 0 ? t.clear : areasOf(decisions),
      to: '/decide',
    },
  ]
}

export const decideToday: TodayEntry = {
  id: 'decide',
  section: 'people_ops',
  order: 1,
  visible: hasPeopleOpsAccess,
  useItems: () => readItems(useDecisions(), ({ decisions }) => decideItems(decisions)),
}
