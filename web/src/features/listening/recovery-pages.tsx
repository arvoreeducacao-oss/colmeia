import { CaretRight, Check } from '@phosphor-icons/react'
import { type FormEvent, useEffect, useState } from 'react'
import { Link } from 'react-router'
import { useResource } from '../../api/use-resource.js'
import { formatCalendarDate, interpolate } from '../../i18n/format.js'
import { usePhone } from '../../phone/use-phone.js'
import { pageTitle } from '../../shell/page-header.js'
import { AlertDialog } from '../../ui/alert-dialog.js'
import { Button, ButtonLink } from '../../ui/button.js'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../../ui/card.js'
import { Checkbox } from '../../ui/checkbox.js'
import { EmptyState } from '../../ui/empty-state.js'
import { FieldLabel, FieldNotes, useFieldIds } from '../../ui/field.js'
import { LockKeyIcon, ShieldWarningIcon, WarningCircleIcon } from '../../ui/icons.js'
import { Input } from '../../ui/input.js'
import { ResourceView } from '../../ui/resource-view.js'
import { useReloadable } from '../time/use-reloadable.js'
import type { Recovery } from './e2e-api.js'
import { listeningMessages } from './messages.js'
import { PhoneRecoveryPage } from './phone-recovery.js'
import { PhoneRecoverySetupPage } from './phone-recovery-setup.js'
import {
  codeGroups,
  giveBackText,
  groupCode,
  isForbidden,
  loadRecoveryPage,
  loadRecoverySetup,
  type RecoveryRequest,
  type RequestState,
  requestErrorsOf,
  requestName,
  type SetupProblem,
  saveCodeAsFile,
  setupErrorOf,
  useRecoveryRequest,
  useRecoverySetup,
} from './recovery-forms.js'
import { dayOf, hourOf } from './view.js'

const text = listeningMessages.recovery
const setup = listeningMessages.recoverySetup

function RecoveryTop({ title }: { title: string }) {
  useEffect(() => {
    document.title = pageTitle(title)
  }, [title])
  return (
    <header className="e-top">
      <nav aria-label={text.crumb} className="ls-crumb">
        <Link className="ls-crumb-link" to="/listening">
          {text.crumb}
        </Link>
        <CaretRight aria-hidden="true" />
        <h1 aria-current="page">{title}</h1>
      </nav>
    </header>
  )
}

export function RequestCardView({
  request,
  code,
  onCode,
  state,
  onGive,
  onDecline,
}: {
  request: RecoveryRequest
  code: string
  onCode: (value: string) => void
  state: RequestState
  onGive: () => void
  onDecline: () => void
}) {
  const name = requestName(request)
  const errors = requestErrorsOf(state)
  const ids = useFieldIds({ label: text.card.codeLabel, hint: text.card.codeHint, error: errors.field })
  const busy = state.kind === 'busy'
  const asked = new Date(request.createdAt)
  return (
    <Card className="vt-card">
      <CardHeader>
        <CardTitle>{interpolate(text.card.title, { name })}</CardTitle>
        <CardDescription>
          {interpolate(text.card.requested, {
            date: formatCalendarDate(dayOf(request.createdAt)),
            time: hourOf(asked.toISOString()),
          })}
          {request.device ? ` ${interpolate(text.card.device, { device: request.device })}` : ''}
          <br />
          {interpolate(text.card.fingerprint, { fingerprint: request.fingerprint })}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form
          className="vt-form"
          noValidate
          onSubmit={(event: FormEvent) => {
            event.preventDefault()
            onGive()
          }}
        >
          <div className="vt-field">
            <FieldLabel ids={ids} label={text.card.codeLabel} />
            <Input
              id={ids.controlId}
              className="vt-code"
              value={groupCode(code)}
              autoComplete="off"
              spellCheck={false}
              autoCapitalize="characters"
              aria-describedby={ids.describedBy}
              aria-invalid={errors.field ? true : undefined}
              onChange={(event) => onCode(event.target.value)}
            />
            <FieldNotes ids={ids} hint={text.card.codeHint} error={errors.field} />
          </div>
          <p className="vt-notice">
            <ShieldWarningIcon className="vt-notice-risk" aria-hidden="true" />
            <span>{text.card.riskNote}</span>
          </p>
          <p className="vt-confirm-with">{interpolate(text.card.confirmWith, { name })}</p>
          {errors.form ? (
            <p className="e-field-error" role="alert">
              {errors.form}
            </p>
          ) : null}
          <div className="vt-actions">
            <Button type="button" disabled={busy} onClick={onDecline}>
              {state.kind === 'busy' && state.action === 'decline' ? text.card.declining : text.card.decline}
            </Button>
            <Button type="submit" variant="primary" disabled={busy}>
              {state.kind === 'busy' && state.action === 'give' ? text.card.giving : text.card.giveBack}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  )
}

function RequestCard({
  request,
  recipientNames,
  onResolved,
}: {
  request: RecoveryRequest
  recipientNames: string[] | null
  onResolved: (message: string) => void
}) {
  const { name, code, state, confirming, setConfirming, attempt, give, decline, type } = useRecoveryRequest(
    request,
    onResolved,
  )
  return (
    <>
      <RequestCardView
        request={request}
        code={code}
        onCode={type}
        state={state}
        onGive={attempt}
        onDecline={() => void decline()}
      />
      <AlertDialog
        open={confirming}
        onOpenChange={setConfirming}
        title={interpolate(text.dialog.title, { name })}
        text={giveBackText(name, recipientNames)}
        confirmLabel={text.dialog.confirm}
        cancelLabel={text.dialog.cancel}
        busy={state.kind === 'busy'}
        onConfirm={() => void give()}
      />
    </>
  )
}

export function RecoveryPage() {
  return usePhone() ? <PhoneRecoveryPage /> : <DeskRecoveryPage />
}

function DeskRecoveryPage() {
  const { resource, reload } = useReloadable(() => loadRecoveryPage)
  const [done, setDone] = useState<string | null>(null)
  const forbidden = isForbidden(resource)
  return (
    <>
      <RecoveryTop title={text.title} />
      <div className="e-body ls-body">
        {forbidden ? (
          <EmptyState icon={LockKeyIcon} title={text.forbidden.title} text={text.forbidden.text} />
        ) : (
          <ResourceView resource={resource} loading={text.loading} shape="form" rows={2} error={text.failure}>
            {({ recovery, names }) => (
              <div className="vt-stack">
                {done ? (
                  <p className="vt-done e-fresh" role="status">
                    <Check aria-hidden="true" />
                    {done}
                  </p>
                ) : null}
                {!recovery.isHolder ? (
                  <EmptyState icon={LockKeyIcon} title={text.forbidden.title} text={text.forbidden.text} />
                ) : !recovery.key ? (
                  <EmptyState
                    icon={WarningCircleIcon}
                    title={text.noKey.title}
                    text={text.noKey.text}
                    action={
                      <ButtonLink variant="primary" to="/listening/recovery/setup">
                        {text.noKey.action}
                      </ButtonLink>
                    }
                  />
                ) : recovery.requests.length === 0 ? (
                  done ? null : (
                    <EmptyState icon={Check} title={text.none.title} text={text.none.text} />
                  )
                ) : (
                  recovery.requests.map((request) => (
                    <RequestCard
                      key={request.id}
                      request={request}
                      recipientNames={names}
                      onResolved={(message) => {
                        setDone(message)
                        reload()
                      }}
                    />
                  ))
                )}
              </div>
            )}
          </ResourceView>
        )}
      </div>
    </>
  )
}

export function RecoverySetupView({
  code,
  replaces,
  confirmed,
  onConfirmed,
  problem,
  busy,
  copied,
  onCopy,
  onDownload,
  onFinish,
}: {
  code: string
  replaces: boolean
  confirmed: boolean
  onConfirmed: (value: boolean) => void
  problem: SetupProblem | null
  busy: boolean
  copied: boolean
  onCopy: () => void
  onDownload: () => void
  onFinish: () => void
}) {
  const error = setupErrorOf(problem)
  const ids = useFieldIds({ error })
  return (
    <Card className="vt-card">
      <CardHeader>
        <CardTitle>{setup.title}</CardTitle>
        <CardDescription>{setup.lead}</CardDescription>
      </CardHeader>
      <CardContent>
        <div className="vt-code-box">
          <span className="e-label" id={`${ids.controlId}-code`}>
            {setup.codeLabel}
          </span>
          <output className="vt-code-text" aria-labelledby={`${ids.controlId}-code`}>
            {codeGroups(code).map((item) => (
              <span key={item.id}>{item.group}</span>
            ))}
          </output>
          <div className="vt-actions">
            <Button size="sm" onClick={onDownload}>
              {setup.download}
            </Button>
            <Button size="sm" onClick={onCopy}>
              {copied ? setup.copied : setup.copy}
            </Button>
          </div>
        </div>
        {replaces ? <p className="vt-muted">{setup.replaces}</p> : null}
        <div className="vt-field">
          <Checkbox checked={confirmed} onChange={onConfirmed} aria-describedby={ids.describedBy}>
            {setup.confirm}
          </Checkbox>
          <FieldNotes ids={ids} error={error} />
        </div>
        <div className="vt-actions">
          <Button variant="primary" disabled={busy} onClick={onFinish}>
            {busy ? setup.finishing : setup.finish}
          </Button>
        </div>
      </CardContent>
    </Card>
  )
}

function RecoverySetupScreen({ recovery }: { recovery: Recovery }) {
  const { code, confirmed, confirm, problem, busy, finished, finish } = useRecoverySetup()
  const [copied, setCopied] = useState(false)
  if (finished)
    return (
      <EmptyState
        icon={Check}
        title={setup.done.title}
        text={setup.done.text}
        action={<ButtonLink to="/listening">{setup.done.back}</ButtonLink>}
      />
    )
  return (
    <RecoverySetupView
      code={code}
      replaces={recovery.key !== null}
      confirmed={confirmed}
      onConfirmed={confirm}
      problem={problem}
      busy={busy}
      copied={copied}
      onCopy={() => {
        navigator.clipboard.writeText(code).then(
          () => setCopied(true),
          () => setCopied(false),
        )
      }}
      onDownload={() => saveCodeAsFile(code)}
      onFinish={() => void finish()}
    />
  )
}

export function RecoverySetupPage() {
  return usePhone() ? <PhoneRecoverySetupPage /> : <DeskRecoverySetupPage />
}

function DeskRecoverySetupPage() {
  const resource = useResource(loadRecoverySetup)
  const forbidden = isForbidden(resource)
  return (
    <>
      <RecoveryTop title={setup.title} />
      <div className="e-body ls-body">
        {forbidden ? (
          <EmptyState icon={LockKeyIcon} title={setup.forbidden.title} text={setup.forbidden.text} />
        ) : (
          <ResourceView
            resource={resource}
            loading={setup.loading}
            shape="form"
            rows={2}
            error={text.failure}
          >
            {(recovery) =>
              recovery.isHolder ? (
                <div className="vt-stack">
                  <RecoverySetupScreen recovery={recovery} />
                </div>
              ) : (
                <EmptyState icon={LockKeyIcon} title={setup.forbidden.title} text={setup.forbidden.text} />
              )
            }
          </ResourceView>
        )}
      </div>
    </>
  )
}
