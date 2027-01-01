import { addDays, type PlanContent } from '../../../../src/development/model.js'
import { interpolate } from '../../i18n/format.js'
import type { Plan } from './api.js'
import { developmentMessages } from './messages.js'

export type Mentor = { id: string; name: string }

const mostActions = 4
const longestTitle = 120

const mentoringOf = (plan: Plan) =>
  (plan.content?.goals ?? []).flatMap((goal) => goal.actions.filter(({ kind }) => kind === 'mentoring'))

export const mentorsOf = (plan: Plan): Mentor[] =>
  mentoringOf(plan).flatMap(({ mentor }) => (mentor ? [{ id: mentor.id, name: mentor.name }] : []))

export function withMentor(
  content: PlanContent,
  person: Mentor,
  { today, before = [] }: { today: string; before?: readonly Mentor[] },
): PlanContent {
  const mentoring = content.goals.some(({ actions }) => actions.some(({ kind }) => kind === 'mentoring'))
  if (mentoring)
    return {
      goals: content.goals.map((goal) => ({
        ...goal,
        actions: goal.actions.map((action) => {
          if (action.kind !== 'mentoring') return action
          const previous = before.find(({ id }) => id === action.mentorId)
          const title = previous ? action.title.replaceAll(previous.name, person.name) : action.title
          return {
            ...action,
            title: title.length > longestTitle ? action.title : title,
            mentorId: person.id,
          }
        }),
      })),
    }
  const roomy = content.goals.find(({ actions }) => actions.length < mostActions)
  return {
    goals: content.goals.map((goal) => {
      if (goal !== roomy) return goal
      const next = Math.max(0, ...goal.actions.map(({ key }) => Number(key.split('_').at(-1)) || 0)) + 1
      return {
        ...goal,
        actions: [
          ...goal.actions,
          {
            key: `action_${goal.key.split('_').at(-1)}_${next}`,
            kind: 'mentoring' as const,
            title: interpolate(developmentMessages.plan.mentoringTitle, { name: person.name }),
            detail: '',
            dueOn: addDays(today, 60),
            trackId: null,
            mentorId: person.id,
            doneAt: null,
          },
        ],
      }
    }),
  }
}

export const hasRoomForMentor = (plan: Plan): boolean =>
  mentoringOf(plan).length > 0 ||
  (plan.content?.goals ?? []).some(({ actions }) => actions.length < mostActions)

export type BlankField = { goalKey: string; actionKey: string | null }

export function firstBlank({ goals }: PlanContent): BlankField | null {
  for (const goal of goals) {
    if (!goal.title.trim()) return { goalKey: goal.key, actionKey: null }
    const action = goal.actions.find(({ title }) => !title.trim())
    if (action) return { goalKey: goal.key, actionKey: action.key }
  }
  return null
}
