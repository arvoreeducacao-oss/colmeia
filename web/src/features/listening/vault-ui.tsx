import { type FormEvent, type ReactNode, useState } from 'react'
import { formatCalendarDate, interpolate, plural } from '../../i18n/format.js'
import { Button } from '../../ui/button.js'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../../ui/card.js'
import { FieldLabel, FieldNotes, useFieldIds } from '../../ui/field.js'
import { EyeSlashIcon, InfoIcon, KeyIcon, LockKeyIcon, ShieldWarningIcon } from '../../ui/icons.js'
import { Input } from '../../ui/input.js'
import { StatusDot } from '../../ui/status-dot.js'
import { Steps } from '../../ui/steps.js'
import type { PersonBrief } from './api.js'
import type { KeyStatus } from './e2e-api.js'
import { listeningMessages } from './messages.js'
import {
  digitsOnly,
  holderAsideOf,
  holderNoticeOf,
  PIN_LENGTH,
  type SetupPurpose,
  type UnlockProblem,
  type UnlockWay,
  unlockErrorsOf,
  useCancelRecovery,
  useKeySetup,
  useShared,
  useUnlock,
} from './vault-forms.js'
import { lockSession, useVaultSession, type VaultSession } from './vault-session.js'
import { dayOf, hourOf } from './view.js'

const text = listeningMessages.vault

function SecretField({
  label,
  value,
  onChange,
  error,
  hint,
  pin = false,
  autoFocus = false,
}: {
  label: string
  value: string
  onChange: (value: string) => void
  error?: string | null
  hint?: string
  pin?: boolean
  autoFocus?: boolean
}) {
  const ids = useFieldIds({ label, hint, error })
  return (
    <div className="vt-field">
      <FieldLabel ids={ids} label={label} />
      <Input
        id={ids.controlId}
        type="password"
        className={pin ? 'vt-pin' : undefined}
        value={value}
        autoComplete="off"
        autoFocus={autoFocus}
        inputMode={pin ? 'numeric' : 'text'}
        maxLength={pin ? PIN_LENGTH : 200}
        aria-describedby={ids.describedBy}
        aria-invalid={error ? true : undefined}
        spellCheck={false}
        onChange={(event) => onChange(pin ? digitsOnly(event.target.value) : event.target.value)}
      />
      <FieldNotes ids={ids} hint={hint} error={error} />
    </div>
  )
}

function Notice({ children, risk = false }: { children: ReactNode; risk?: boolean }) {
  return (
    <p className="vt-notice">
      {risk ? (
        <ShieldWarningIcon className="vt-notice-risk" aria-hidden="true" />
      ) : (
        <InfoIcon aria-hidden="true" />
      )}
      <span>{children}</span>
    </p>
  )
}

export function UnlockedBar({ session }: { session: VaultSession }) {
  const shared = useShared(session)
  return (
    <div className="vt-bar" role="status">
      <span className="vt-bar-state">
        <StatusDot status="ok" />
        <span>{text.bar.unlocked}</span>
        {shared > 0 ? <small>{plural(shared, text.unlock.shared)}</small> : null}
      </span>
      <Button size="sm" onClick={lockSession}>
        <LockKeyIcon aria-hidden="true" />
        {text.bar.lockNow}
      </Button>
    </div>
  )
}

export function UnlockCardView({
  way,
  secret,
  onSecret,
  busy,
  problem,
  onSubmit,
  onForgot,
}: {
  way: UnlockWay
  secret: string
  onSecret: (value: string) => void
  busy: boolean
  problem: UnlockProblem | null
  onSubmit: () => void
  onForgot: () => void
}) {
  const errors = unlockErrorsOf(problem, way)
  return (
    <Card className="vt-card vt-strip">
      <CardContent>
        {problem === 'mismatch' ? (
          <div className="vt-alert" role="alert">
            <ShieldWarningIcon aria-hidden="true" />
            <span>
              <b>{text.unlock.mismatchTitle}</b>
              {text.unlock.mismatchText}
            </span>
          </div>
        ) : null}
        <div className="vt-strip-row">
          <div className="vt-strip-head">
            <LockKeyIcon className="vt-mark" aria-hidden="true" />
            <div>
              <CardTitle>{text.unlock.title}</CardTitle>
              <CardDescription>{way === 'pin' ? text.unlock.lead : text.unlock.phraseLead}</CardDescription>
              <button type="button" className="vt-link vt-strip-link" onClick={onForgot}>
                {text.unlock.forgot}
              </button>
            </div>
          </div>
          <form
            className="vt-inline"
            noValidate
            onSubmit={(event: FormEvent) => {
              event.preventDefault()
              if (!busy) onSubmit()
            }}
          >
            <SecretField
              label={way === 'pin' ? text.unlock.pinLabel : text.unlock.phraseLabel}
              value={secret}
              onChange={onSecret}
              error={errors.field}
              pin={way === 'pin'}
              autoFocus
            />
            <Button type="submit" variant="primary">
              {busy ? text.unlock.busy : text.unlock.submit}
            </Button>
          </form>
        </div>
        {errors.form ? (
          <p className="e-field-error" role="alert">
            {errors.form}
          </p>
        ) : null}
      </CardContent>
    </Card>
  )
}

export function UnlockCard({ status, onForgot }: { status: KeyStatus; onForgot: () => void }) {
  const { way, secret, busy, problem, submit, type } = useUnlock(status)
  return (
    <UnlockCardView
      way={way}
      secret={secret}
      onSecret={type}
      busy={busy}
      problem={problem}
      onSubmit={() => void submit()}
      onForgot={onForgot}
    />
  )
}

function SetupAside({ holder, ready }: { holder: PersonBrief | null; ready: boolean }) {
  return (
    <aside className="vt-aside" aria-labelledby="vt-aside-title">
      <h3 id="vt-aside-title" className="vt-aside-title">
        {text.setup.asideTitle}
      </h3>
      <ul className="vt-aside-list">
        <li>
          <LockKeyIcon aria-hidden="true" />
          <span>{text.setup.asideOnlyYou}</span>
        </li>
        <li>
          <EyeSlashIcon aria-hidden="true" />
          <span>{text.setup.asideNobody}</span>
        </li>
        <li>
          <KeyIcon aria-hidden="true" />
          <span>{holderAsideOf(holder, ready)}</span>
        </li>
      </ul>
    </aside>
  )
}

export function KeySetupCard({
  purpose,
  holder,
  recoveryReady = true,
  person,
  onDone,
  onBack,
}: {
  purpose: SetupPurpose
  holder: PersonBrief | null
  recoveryReady?: boolean
  person: { id: string; name: string }
  onDone: () => void
  onBack?: () => void
}) {
  const setup = useKeySetup({ purpose, holder, person, onDone })
  const { phase, first, second, busy, problem, problemText, copied } = setup
  const recover = purpose === 'recover'

  if (recover && !holder)
    return (
      <Card className="vt-card">
        <CardHeader>
          <CardTitle>{text.recover.title}</CardTitle>
          <CardDescription>{text.recover.leadNoName}</CardDescription>
        </CardHeader>
        {onBack ? (
          <CardContent>
            <div className="vt-actions">
              <Button onClick={onBack}>{text.recover.back}</Button>
            </div>
          </CardContent>
        ) : null}
      </Card>
    )

  if (phase === 'unsupported')
    return (
      <Card className="vt-card">
        <CardHeader>
          <CardTitle>{text.setup.unsupportedTitle}</CardTitle>
          <CardDescription>{text.setup.unsupportedLead}</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="vt-actions">
            <Button onClick={() => void setup.copyAddress()}>{text.setup.otherBrowser}</Button>
            <Button variant="primary" onClick={setup.startPhrase}>
              {text.setup.withPhrase}
            </Button>
          </div>
          {copied ? (
            <p className="vt-muted" role="status">
              {copied === 'done' ? text.setup.addressCopied : text.setup.addressFailed}
            </p>
          ) : null}
          {onBack ? (
            <button type="button" className="vt-link" onClick={onBack}>
              {text.setup.back}
            </button>
          ) : null}
        </CardContent>
      </Card>
    )

  if (phase === 'phrase')
    return (
      <Card className="vt-card">
        <CardHeader>
          <CardTitle>{text.setup.phraseTitle}</CardTitle>
          <CardDescription>{text.setup.phraseLead}</CardDescription>
        </CardHeader>
        <CardContent>
          <form
            className="vt-form"
            noValidate
            onSubmit={(event: FormEvent) => {
              event.preventDefault()
              setup.submitPhrase()
            }}
          >
            <SecretField
              label={text.setup.phraseLabel}
              value={first}
              onChange={setup.typeFirst}
              error={problem === 'phraseShort' ? text.setup.phraseShort : null}
            />
            <SecretField
              label={text.setup.phraseRepeat}
              value={second}
              onChange={setup.typeSecond}
              error={problem === 'phraseMismatch' ? text.setup.phraseMismatch : null}
            />
            {problem === 'failed' ? (
              <p className="e-field-error" role="alert">
                {problemText}
              </p>
            ) : null}
            <div className="vt-actions">
              <Button type="button" onClick={setup.leavePhrase} disabled={busy}>
                {text.setup.back}
              </Button>
              <Button type="submit" variant="primary" disabled={busy}>
                {busy ? setup.busyLabel : setup.submitLabel}
              </Button>
            </div>
          </form>
          {recover ? null : <Notice>{holderNoticeOf(holder, recoveryReady)}</Notice>}
        </CardContent>
      </Card>
    )

  const current = phase === 'device' ? 0 : 1
  return (
    <Card className="vt-card vt-wide">
      <CardHeader>
        <CardTitle>{setup.title}</CardTitle>
        <CardDescription>{setup.lead}</CardDescription>
      </CardHeader>
      <CardContent>
        <div className="vt-setup-grid">
          <div className="vt-setup-main">
            <Steps
              label={text.setup.stepsLabel}
              current={current}
              steps={[
                {
                  key: 'device',
                  title: text.setup.deviceStep,
                  decision: `${text.setup.deviceDone} · ${setup.device}`,
                  content: (
                    <div className="vt-step">
                      <p className="vt-muted">{text.setup.deviceHint}</p>
                      <div className="vt-actions">
                        <Button variant="primary" disabled={busy} onClick={() => void setup.registerDevice()}>
                          {busy ? text.setup.deviceBusy : text.setup.deviceButton}
                        </Button>
                      </div>
                      {problemText ? (
                        <p className="e-field-error" role="alert">
                          {problemText}
                        </p>
                      ) : null}
                    </div>
                  ),
                },
                {
                  key: 'pin',
                  title: text.setup.pinStep,
                  content: (
                    <form
                      className="vt-form"
                      noValidate
                      onSubmit={(event: FormEvent) => {
                        event.preventDefault()
                        setup.submitPin()
                      }}
                    >
                      <SecretField
                        label={text.setup.pinLabel}
                        value={first}
                        onChange={setup.typeFirst}
                        hint={text.setup.pinHint}
                        error={problem === 'pinShort' ? text.setup.pinShort : null}
                        pin
                        autoFocus
                      />
                      <SecretField
                        label={text.setup.pinRepeat}
                        value={second}
                        onChange={setup.typeSecond}
                        error={problem === 'pinMismatch' ? text.setup.pinMismatch : null}
                        pin
                      />
                      {problem === 'failed' ? (
                        <p className="e-field-error" role="alert">
                          {problemText}
                        </p>
                      ) : null}
                      <div className="vt-actions">
                        <Button type="submit" variant="primary" disabled={busy}>
                          {busy ? setup.busyLabel : setup.submitLabel}
                        </Button>
                      </div>
                    </form>
                  ),
                },
              ]}
            />
            {recover ? <p className="vt-muted">{text.recover.note}</p> : null}
            {onBack ? (
              <button type="button" className="vt-link" onClick={onBack}>
                {recover ? text.recover.back : text.setup.back}
              </button>
            ) : null}
          </div>
          {recover ? null : <SetupAside holder={holder} ready={recoveryReady} />}
        </div>
      </CardContent>
    </Card>
  )
}

export function PendingRecoveryCard({
  status,
  holder,
  onChanged,
}: {
  status: KeyStatus
  holder: PersonBrief | null
  onChanged: () => void
}) {
  const request = status.request
  const { busy, failed, cancel } = useCancelRecovery(request?.id, onChanged)
  if (!request) return null
  const when = new Date(request.createdAt)
  return (
    <Card className="vt-card">
      <CardHeader>
        <CardTitle>{text.pending.title}</CardTitle>
        <CardDescription>
          {holder ? interpolate(text.pending.text, { name: holder.name }) : text.pending.textNoName}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <p className="vt-muted">
          {interpolate(text.pending.sent, {
            date: formatCalendarDate(dayOf(request.createdAt)),
            time: hourOf(when.toISOString()),
          })}
        </p>
        {failed ? (
          <p className="e-field-error" role="alert">
            {text.pending.failed}
          </p>
        ) : null}
        <div className="vt-actions">
          <Button disabled={busy} onClick={() => void cancel()}>
            {busy ? text.pending.cancelling : text.pending.cancel}
          </Button>
        </div>
      </CardContent>
    </Card>
  )
}

export function VaultGate({
  status,
  holder,
  recoveryReady = true,
  person,
  onChanged,
}: {
  status: KeyStatus
  holder: PersonBrief | null
  recoveryReady?: boolean
  person: { id: string; name: string }
  onChanged: () => void
}) {
  const session = useVaultSession()
  const [recovering, setRecovering] = useState(false)
  if (session) return null
  if (status.request) return <PendingRecoveryCard status={status} holder={holder} onChanged={onChanged} />
  if (!status.key)
    return (
      <KeySetupCard
        purpose="create"
        holder={holder}
        recoveryReady={recoveryReady}
        person={person}
        onDone={onChanged}
      />
    )
  if (recovering)
    return (
      <KeySetupCard
        purpose="recover"
        holder={holder}
        person={person}
        onDone={onChanged}
        onBack={() => setRecovering(false)}
      />
    )
  return <UnlockCard status={status} onForgot={() => setRecovering(true)} />
}
