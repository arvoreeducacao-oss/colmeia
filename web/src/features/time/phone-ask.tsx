import { type FormEvent, type ReactNode, useState } from 'react'
import { interpolate, plural } from '../../i18n/format.js'
import { haptic } from '../../phone/app-bridge.js'
import { usePhoneNotice } from '../../phone/frame.js'
import { Button } from '../../ui/button.js'
import { CalendarPanel } from '../../ui/calendar.js'
import { Checkbox } from '../../ui/checkbox.js'
import { addDays, addMonths, type DateRange, endOfMonth, pickDay, startOfMonth } from '../../ui/date.js'
import { HoldNote } from '../../ui/hold.js'
import { RadioGroup } from '../../ui/radio-group.js'
import type { MyTimeOff, TimeOffKind } from './api.js'
import { type AskCheck, type AskFailure, checkAsk, useAskTimeOff } from './asking.js'
import { hasEstimatedDays } from './balance.js'
import { capital, dayAndMonth, longRange, weekdayName } from './format.js'
import { messages } from './messages.js'
import { failureMessage } from './pending.js'
import { phoneTimeOffMessages } from './phone-messages.js'

const form = messages.form
const t = phoneTimeOffMessages.ask
const noDays: DateRange = { start: null, end: null }
const fewDays = 7

export function openingMonth(earliest: string): string {
  const last = endOfMonth(earliest)
  return addDays(earliest, fewDays - 1) > last ? startOfMonth(addMonths(earliest, 1)) : earliest
}

export function nextRange(range: DateRange, day: string): DateRange {
  const open = range.start !== null && range.end === null
  return pickDay(open ? range : noDays, day, open ? 'end' : 'start').range
}

export function failureText(failure: AskFailure, online: boolean): string {
  if (failure !== 'unreachable') return failureMessage(failure)
  return online ? form.errors.unknown : t.offline
}

const weekdayAndDate = (date: string) => `${capital(weekdayName(date))}, ${dayAndMonth(date)}`

function balanceText({ left, others }: AskCheck): string | undefined {
  if (left === undefined) return undefined
  return plural(left, others ? t.leftWithOthers : t.left)
}

export function AskSummary({
  kind,
  range,
  check,
  noticeDays,
}: {
  kind: TimeOffKind
  range: DateRange
  check: AskCheck | undefined
  noticeDays: number
}): ReactNode {
  if (!range.start) {
    const notice =
      kind === 'vacation' && noticeDays > 0
        ? interpolate(form.noticeHint, { days: String(noticeDays) })
        : undefined
    return [kind === 'vacation' ? t.pickVacation : t.pickDayOff, notice].filter(Boolean).join(' ')
  }
  if (!check) return interpolate(t.pickEnd, { date: dayAndMonth(range.start) })
  const end = range.end ?? range.start
  const when = range.start === end ? weekdayAndDate(end) : longRange(range.start, end)
  const days = plural(check.days, messages.timeOff.remaining)
  const rest = check.problem ? <span className="tq-problem">{check.problem}</span> : balanceText(check)
  return (
    <>
      <b>{kind === 'vacation' ? interpolate(t.vacationDays, { when, days }) : `${when}.`}</b>{' '}
      {kind === 'day_off' && !check.problem ? plural(check.days, t.dayOffDays) : rest}
    </>
  )
}

export function PhoneAskForm({
  mine,
  today,
  initialKind = 'vacation',
  onSent,
}: {
  mine: MyTimeOff
  today: string
  initialKind?: TimeOffKind
  onSent: () => void
}) {
  const notify = usePhoneNotice()
  const [kind, setKind] = useState<TimeOffKind>(initialKind)
  const [range, setRange] = useState<DateRange>(noDays)
  const [sell, setSell] = useState<'yes' | 'no' | null>(null)
  const [advance, setAdvance] = useState(false)
  const [unanswered, setUnanswered] = useState(false)
  const { sending, failure, send } = useAskTimeOff(() => {
    haptic('done')
    notify({ tone: 'ok', text: form.sent })
    onSent()
  })
  const vacation = kind === 'vacation'
  const noticeDays = mine.vacationNoticeDays
  const earliestOf = (chosen: TimeOffKind) => (chosen === 'vacation' ? addDays(today, noticeDays) : today)
  const earliest = earliestOf(kind)
  const [month] = useState(() => openingMonth(earliest))
  const end = range.end ?? (vacation ? null : range.start)
  const check =
    range.start && end ? checkAsk(kind, { startDate: range.start, endDate: end }, mine, today) : undefined

  const choose = (chosen: TimeOffKind) => {
    haptic('pick')
    setKind(chosen)
    if (range.start && range.start < earliestOf(chosen)) setRange(noDays)
  }

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (!range.start || !end || check?.problem) return
    if (vacation && sell === null) {
      haptic('wrong')
      setUnanswered(true)
      return
    }
    const sent = await send({
      kind,
      startDate: range.start,
      endDate: end,
      ...(vacation ? { sellDays: sell === 'yes', thirteenthAdvance: advance } : {}),
    })
    if (!sent) haptic('wrong')
  }

  return (
    <form className="tq-ask-form" noValidate onSubmit={(event) => void submit(event)}>
      <RadioGroup
        label={form.kind}
        hideLabel
        look="plain"
        className="phn-seg is-wide"
        options={[
          { value: 'vacation', label: form.vacation },
          { value: 'day_off', label: form.dayOff },
        ]}
        value={kind}
        onChange={choose}
      />
      <div className="phn-month">
        <CalendarPanel
          marks={vacation ? range : { start: range.start, end: range.end }}
          initial={month}
          today={today}
          bounds={{ min: earliest }}
          range
          onPick={(day) => {
            haptic('pick')
            setRange((current) => nextRange(current, day))
          }}
        />
      </div>
      <p className="tq-ask-summary" aria-live="polite">
        <AskSummary kind={kind} range={range} check={check} noticeDays={noticeDays} />
      </p>
      {vacation && hasEstimatedDays(mine.periods) ? <p className="tq-hint">{form.estimatedHint}</p> : null}
      {vacation ? (
        <>
          <div className="tq-question">
            <span aria-hidden="true">{form.sellDays}</span>
            <RadioGroup
              label={form.sellDays}
              hideLabel
              look="plain"
              className="phn-seg"
              required
              options={[
                { value: 'no', label: form.sellNo },
                { value: 'yes', label: form.sellYes },
              ]}
              value={sell}
              onChange={(value) => {
                haptic('pick')
                setSell(value)
                setUnanswered(false)
              }}
            />
          </div>
          {unanswered ? (
            <p className="tq-problem" role="alert">
              {form.sellMissing}
            </p>
          ) : null}
          <Checkbox
            className="tq-check"
            checked={advance}
            onChange={(checked) => {
              haptic('pick')
              setAdvance(checked)
            }}
          >
            <span>{form.thirteenthAdvance}</span>
          </Checkbox>
        </>
      ) : null}
      <div className="phn-sheet-actions tq-ask-send">
        <HoldNote />
        {failure ? (
          <p className="tq-problem" role="alert">
            {failureText(failure, globalThis.navigator?.onLine !== false)}
          </p>
        ) : null}
        <Button type="submit" variant="primary" sends disabled={sending || !check || Boolean(check.problem)}>
          {sending ? form.sending : form.submit}
        </Button>
      </div>
    </form>
  )
}
