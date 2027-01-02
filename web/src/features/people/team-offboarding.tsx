import { useId, useState } from 'react'
import { z } from 'zod'
import { ApiError } from '../../api/fetch-json.js'
import { interpolate, plural } from '../../i18n/format.js'
import { AlertDialog } from '../../ui/alert-dialog.js'
import { Button } from '../../ui/button.js'
import { localToday } from '../../ui/date.js'
import { DatePicker } from '../../ui/date-picker.js'
import { WarningCircleIcon } from '../../ui/icons.js'
import { Textarea } from '../../ui/input.js'
import { messages } from './messages.js'

const text = messages.myTeam.offboard

export const MAX_OFFBOARDINGS = 30
export const MIN_REASON = 3

const resultSchema = z.object({
  created: z.array(z.object({ personId: z.string(), requestId: z.string() })),
  failed: z.array(z.object({ personId: z.string(), error: z.string() })),
})
export type OffboardingResult = z.infer<typeof resultSchema>

export async function requestOffboardings(
  personIds: readonly string[],
  reason: string,
  lastDay: string,
  fetcher: typeof fetch = fetch,
): Promise<OffboardingResult> {
  const path = '/api/offboarding/requests'
  const response = await fetcher(path, {
    method: 'POST',
    credentials: 'same-origin',
    headers: { accept: 'application/json', 'content-type': 'application/json' },
    body: JSON.stringify({ personIds, text: reason, lastDay }),
  })
  if (!response.ok) throw new ApiError(response.status, path)
  return resultSchema.parse(await response.json())
}

export type Outcome = { at: string; created: number; failedNames: string[]; failedIds: string[] }

export function outcomeLines(outcome: Omit<Outcome, 'failedIds'>): string[] {
  const lines: string[] = []
  if (outcome.created > 0) {
    lines.push(interpolate(plural(outcome.created, text.done), { time: outcome.at }))
  }
  if (outcome.failedNames.length > 0) {
    lines.push(interpolate(text.failed, { names: outcome.failedNames.join(', ') }))
  }
  return lines
}

const hourOf = (date: Date) =>
  date.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' })

export function useOffboarding({
  chosen,
  names,
  onDone,
}: {
  chosen: readonly string[]
  names: Record<string, string>
  onDone: (outcome: Outcome) => void
}) {
  const [reason, setReason] = useState('')
  const [lastDay, setLastDay] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [missing, setMissing] = useState(false)
  const [noDay, setNoDay] = useState(false)
  return {
    reason,
    lastDay,
    busy,
    error,
    missing,
    noDay,
    write: (value: string) => {
      setReason(value)
      if (missing && value.trim().length >= MIN_REASON) setMissing(false)
    },
    pickDay: (day: string | null) => {
      setLastDay(day)
      if (day) setNoDay(false)
    },
    forgive: () => {
      setError(null)
      setMissing(false)
      setNoDay(false)
    },
    check: () => {
      const short = reason.trim().length < MIN_REASON
      setMissing(short)
      setNoDay(lastDay === null)
      return !short && lastDay !== null
    },
    send: async () => {
      if (lastDay === null) return
      setBusy(true)
      setError(null)
      try {
        const result = await requestOffboardings(chosen, reason.trim(), lastDay)
        const failedIds = result.failed.map((item) => item.personId)
        onDone({
          at: hourOf(new Date()),
          created: result.created.length,
          failedNames: failedIds.map((id) => names[id] ?? id),
          failedIds,
        })
      } catch {
        setError(text.dialog.error)
      } finally {
        setBusy(false)
      }
    },
  }
}

export type Offboarding = ReturnType<typeof useOffboarding>

export function OffboardingFields({ request, onPage = false }: { request: Offboarding; onPage?: boolean }) {
  const fieldId = useId()
  const errorId = `${fieldId}-error`
  return (
    <>
      <DatePicker
        className={onPage ? undefined : 'mt-offboard-day'}
        label={text.dialog.lastDayLabel}
        error={request.noDay ? text.dialog.lastDayMissing : undefined}
        min={localToday()}
        value={request.lastDay}
        onChange={request.pickDay}
      />
      <div className={onPage ? 'e-field' : 'mt-offboard-why'}>
        <label className="e-label" htmlFor={fieldId}>
          {text.dialog.reasonLabel}
        </label>
        <Textarea
          id={fieldId}
          rows={3}
          maxLength={4000}
          value={request.reason}
          placeholder={text.dialog.reasonPlaceholder}
          aria-invalid={request.missing ? true : undefined}
          aria-describedby={request.missing ? errorId : undefined}
          onChange={(event) => request.write(event.target.value)}
        />
        {request.missing ? (
          <p id={errorId} className="e-field-error" role="alert">
            {onPage ? <WarningCircleIcon weight="fill" aria-hidden="true" /> : null}
            {text.dialog.reasonMissing}
          </p>
        ) : null}
      </div>
    </>
  )
}

export function OffboardingBar({
  chosen,
  names,
  onCancel,
  onDone,
}: {
  chosen: readonly string[]
  names: Record<string, string>
  onCancel: () => void
  onDone: (outcome: Outcome) => void
}) {
  const [open, setOpen] = useState(false)
  const [nudge, setNudge] = useState(false)
  const request = useOffboarding({
    chosen,
    names,
    onDone: (outcome) => {
      setOpen(false)
      onDone(outcome)
    },
  })
  const count = chosen.length
  return (
    <section className="mt-offboard-bar" aria-label={text.barLabel}>
      <span className="mt-offboard-count e-num" aria-live="polite">
        {count === 0 ? (nudge ? text.pickFirst : text.pick) : plural(count, text.chosen)}
      </span>
      <Button size="sm" variant="quiet" onClick={onCancel}>
        {text.cancel}
      </Button>
      <Button
        size="sm"
        variant="primary"
        onClick={() => {
          if (count === 0) {
            setNudge(true)
            return
          }
          setNudge(false)
          setOpen(true)
        }}
      >
        {text.request}
      </Button>
      <AlertDialog
        open={open}
        onOpenChange={(next) => {
          setOpen(next)
          if (!next) request.forgive()
        }}
        title={plural(count, text.dialog.title)}
        text={text.dialog.text}
        confirmLabel={plural(count, text.dialog.confirm)}
        cancelLabel={text.dialog.cancel}
        busy={request.busy}
        error={request.error}
        onConfirm={() => {
          if (request.check()) void request.send()
        }}
      >
        <ul className="mt-offboard-names">
          {chosen.map((id) => (
            <li key={id}>{names[id] ?? id}</li>
          ))}
        </ul>
        <OffboardingFields request={request} />
      </AlertDialog>
    </section>
  )
}
