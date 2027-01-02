import { useEffect, useRef, useState } from 'react'
import type { PlanContent } from '../../../../src/development/model.js'
import { interpolate } from '../../i18n/format.js'
import { haptic } from '../../phone/app-bridge.js'
import { ByAi } from '../../phone/by-ai.js'
import { usePhoneNotice } from '../../phone/frame.js'
import { useGoBack } from '../../phone/go-back.js'
import { GrowingField } from '../../phone/growing-field.js'
import { Button } from '../../ui/button.js'
import { DatePicker } from '../../ui/date-picker.js'
import { HoldNote } from '../../ui/hold.js'
import { TrashIcon } from '../../ui/icons.js'
import { LeaveGuard, useLeaveGuard } from '../listening/tell-guard.js'
import { changedMeanwhile, contentOf, type Plan, savePlan, teamPlanRoute } from './api.js'
import { developmentMessages } from './messages.js'
import { actionKindText } from './phone-plan.js'
import { type BlankField, firstBlank } from './plan-edit.js'
import { requestError } from './plan-view.js'

const shared = developmentMessages.plan
const t = developmentMessages.phone.team
const longest = { goal: 100, why: 400, action: 120 }

type Goal = PlanContent['goals'][number]
type Action = Goal['actions'][number]

const oneLine = (value: string) => value.replace(/\s*\n\s*/g, ' ')

export function PhonePlanForm({
  plan,
  onSaved,
  onStale,
}: {
  plan: Plan
  onSaved: (plan: Plan) => void
  onStale: () => void
}) {
  const notify = usePhoneNotice()
  const toPlan = useGoBack(teamPlanRoute(plan.id))
  const [content, setContent] = useState(() => contentOf(plan))
  const [dirty, setDirty] = useState(false)
  const [blank, setBlank] = useState<(BlankField & { round: number }) | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const form = useRef<HTMLFormElement>(null)
  const guard = useLeaveGuard(dirty)
  const views = plan.content?.goals ?? []
  const written = new Set(plan.aiWritten)
  const original = contentOf(plan)

  useEffect(() => {
    if (blank) form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()
  }, [blank])

  const byAi = (field: string, value: string, before: string | undefined) =>
    written.has(field) && value === before ? <ByAi>{shared.aiWrote}</ByAi> : null
  const changeGoal = (key: string, patch: Partial<Goal>) => {
    setDirty(true)
    setContent(({ goals }) => ({
      goals: goals.map((goal) => (goal.key === key ? { ...goal, ...patch } : goal)),
    }))
  }
  const changeAction = (goal: Goal, key: string, patch: Partial<Action>) =>
    changeGoal(goal.key, {
      actions: goal.actions.map((action) => (action.key === key ? { ...action, ...patch } : action)),
    })

  const save = async () => {
    if (busy) return
    const missing = firstBlank(content)
    if (missing) {
      haptic('wrong')
      setBlank((current) => ({ ...missing, round: (current?.round ?? 0) + 1 }))
      return
    }
    setBusy(true)
    setError(null)
    try {
      const saved = await savePlan(plan.id, content)
      guard.allow()
      haptic('done')
      notify({ tone: 'ok', text: t.edit.saved })
      onSaved(saved)
      toPlan()
    } catch (caught) {
      haptic('wrong')
      setBusy(false)
      if (!changedMeanwhile(caught)) return setError(requestError(caught))
      guard.allow()
      notify({ tone: 'warn', text: t.changed })
      onStale()
      toPlan()
    }
  }

  return (
    <form
      ref={form}
      className="phn-form dp-form"
      noValidate
      onSubmit={(event) => {
        event.preventDefault()
        void save()
      }}
    >
      {content.goals.map((goal, goalIndex) => {
        const view = views.find(({ key }) => key === goal.key)
        const before = original.goals.find(({ key }) => key === goal.key)
        return (
          <fieldset key={goal.key} className="dp-edit">
            <legend>{interpolate(shared.goalTitle, { number: goalIndex + 1 })}</legend>
            <GrowingField
              label={t.edit.goal}
              hideLabel
              rows={1}
              value={goal.title}
              max={longest.goal}
              note={byAi(`${goal.key}.title`, goal.title, before?.title)}
              error={
                blank?.goalKey === goal.key && blank.actionKey === null && !goal.title.trim()
                  ? t.edit.blankGoal
                  : undefined
              }
              onChange={(title) => changeGoal(goal.key, { title: oneLine(title) })}
            />
            <GrowingField
              label={shared.why}
              rows={2}
              value={goal.why}
              max={longest.why}
              note={byAi(`${goal.key}.why`, goal.why, before?.why)}
              onChange={(why) => changeGoal(goal.key, { why })}
            />
            {goal.actions.map((action, index) => {
              const number = index + 1
              const shown = view?.actions.find(({ key }) => key === action.key)
              return (
                <fieldset key={action.key} className="dp-edit-action">
                  <legend>{interpolate(t.edit.action, { number })}</legend>
                  <GrowingField
                    label={interpolate(t.edit.action, { number })}
                    hideLabel
                    rows={1}
                    value={action.title}
                    max={longest.action}
                    note={byAi(
                      `${action.key}.title`,
                      action.title,
                      before?.actions.find(({ key }) => key === action.key)?.title,
                    )}
                    aside={shown ? <span className="dp-kind">{actionKindText(shown)}</span> : null}
                    error={
                      blank?.actionKey === action.key && !action.title.trim() ? t.edit.blankAction : undefined
                    }
                    onChange={(title) => changeAction(goal, action.key, { title: oneLine(title) })}
                  />
                  <div className="dp-edit-foot">
                    <DatePicker
                      label={t.edit.due}
                      value={action.dueOn}
                      onChange={(dueOn) => (dueOn ? changeAction(goal, action.key, { dueOn }) : undefined)}
                    />
                    {goal.actions.length > 1 ? (
                      <Button
                        className="dp-remove"
                        aria-label={interpolate(t.edit.remove, { number })}
                        onClick={() => {
                          haptic('tap')
                          changeGoal(goal.key, {
                            actions: goal.actions.filter(({ key }) => key !== action.key),
                          })
                        }}
                      >
                        <TrashIcon weight="bold" aria-hidden="true" />
                      </Button>
                    ) : null}
                  </div>
                </fieldset>
              )
            })}
          </fieldset>
        )
      })}
      <div className="phn-send">
        <HoldNote />
        {error ? (
          <p className="e-field-error" role="alert">
            {error}
          </p>
        ) : null}
        <Button type="submit" variant="primary" sends aria-busy={busy}>
          {busy ? shared.working : shared.save}
        </Button>
      </div>
      <LeaveGuard blocker={guard.blocker} {...t.edit.leave} />
    </form>
  )
}
