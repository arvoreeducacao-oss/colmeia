import { Check } from '@phosphor-icons/react'
import { type FormEvent, useState } from 'react'
import { useSearchParams } from 'react-router'
import { formatCalendarDate, interpolate } from '../../i18n/format.js'
import { haptic } from '../../phone/app-bridge.js'
import { PhoneEmpty } from '../../phone/empty.js'
import { usePhoneNotice } from '../../phone/frame.js'
import { useGoBack } from '../../phone/go-back.js'
import { PhoneLoading } from '../../phone/loading.js'
import { PhoneRow } from '../../phone/rows.js'
import { PhoneTrouble } from '../../phone/trouble.js'
import { AlertDialog } from '../../ui/alert-dialog.js'
import { useAutoGrow } from '../../ui/auto-grow.js'
import { Avatar } from '../../ui/avatar.js'
import { Bone } from '../../ui/bone.js'
import { Button, ButtonLink } from '../../ui/button.js'
import { FieldLabel, FieldNotes, useFieldIds } from '../../ui/field.js'
import { HoldNote } from '../../ui/hold.js'
import { LockKeyIcon, WarningCircleIcon } from '../../ui/icons.js'
import { Textarea } from '../../ui/input.js'
import { useReloadable } from '../time/use-reloadable.js'
import type { Recovery } from './e2e-api.js'
import { recoveryRoute, recoverySetupRoute, requestRoute } from './listening-routes.js'
import { listeningMessages } from './messages.js'
import {
  groupCode,
  isForbidden,
  loadRecoveryPage,
  type RecoveryRequest,
  type RequestState,
  requestErrorsOf,
  requestName,
  useRecoveryRequest,
} from './recovery-forms.js'
import { dayOf, hourOf } from './view.js'
import './phone-listening.css'

const text = listeningMessages.recovery
const own = listeningMessages.phone.recovery

const askedOf = ({ createdAt }: RecoveryRequest) =>
  interpolate(text.card.requested, { date: formatCalendarDate(dayOf(createdAt)), time: hourOf(createdAt) })

export const noticeText = (name: string, recipients: readonly string[] | null) =>
  recipients && recipients.length > 0
    ? interpolate(text.dialog.textNamed, {
        names: [name, ...recipients.filter((recipient) => recipient !== name)].join(', '),
      })
    : interpolate(text.dialog.text, { name })

function CodeField({
  value,
  error,
  onChange,
}: {
  value: string
  error: string | null
  onChange: (value: string) => void
}) {
  const ids = useFieldIds({ hint: text.card.codeHint, error })
  const shown = groupCode(value)
  const ref = useAutoGrow(shown)
  return (
    <div className="e-field">
      <FieldLabel ids={ids} label={text.card.codeLabel} />
      <Textarea
        ref={ref}
        id={ids.controlId}
        className="is-growing lst-code"
        rows={2}
        autoComplete="off"
        autoCorrect="off"
        autoCapitalize="characters"
        spellCheck={false}
        aria-invalid={error ? true : undefined}
        aria-describedby={ids.describedBy}
        value={shown}
        onChange={(event) => onChange(event.target.value)}
      />
      <FieldNotes ids={ids} hint={text.card.codeHint} error={error} />
    </div>
  )
}

export function RequestView({
  request,
  code,
  state,
  onCode,
  onGive,
  onDecline,
}: {
  request: RecoveryRequest
  code: string
  state: RequestState
  onCode: (code: string) => void
  onGive: () => void
  onDecline: () => void
}) {
  const name = requestName(request)
  const errors = requestErrorsOf(state)
  const busy = state.kind === 'busy'
  const doing = busy ? state.action : null
  return (
    <form
      className="phn-form"
      noValidate
      onSubmit={(event: FormEvent) => {
        event.preventDefault()
        if (!busy) onGive()
      }}
    >
      <div className="lst-who">
        <Avatar name={name} personId={request.person?.id} size="lg" />
        <div>
          <h2>{name}</h2>
          <p>{askedOf(request)}</p>
        </div>
      </div>
      <p className="lst-confirm">{interpolate(text.card.confirmWith, { name })}</p>
      <dl className="phn-facts">
        {request.device ? (
          <div>
            <dt>{own.device}</dt>
            <dd>{request.device}</dd>
          </div>
        ) : null}
        <div>
          <dt>{own.newKey}</dt>
          <dd className="is-code">{request.fingerprint}</dd>
        </div>
      </dl>
      <CodeField value={code} error={errors.field} onChange={onCode} />
      <p className="phn-form-note">{text.card.riskNote}</p>
      <div className="phn-send lst-two">
        {errors.form ? (
          <p className="e-field-error" role="alert">
            {errors.form}
          </p>
        ) : null}
        <HoldNote />
        <Button type="submit" variant="primary" sends disabled={busy || code.trim() === ''}>
          {doing === 'give' ? text.card.giving : text.card.giveBack}
        </Button>
        <Button sends disabled={busy} onClick={onDecline}>
          {doing === 'decline' ? text.card.declining : text.card.decline}
        </Button>
      </div>
    </form>
  )
}

function RequestScreen({
  request,
  names,
  onResolved,
}: {
  request: RecoveryRequest
  names: readonly string[] | null
  onResolved: (message: string) => void
}) {
  const [refusing, setRefusing] = useState(false)
  const { name, code, state, confirming, setConfirming, attempt, give, decline, type } = useRecoveryRequest(
    request,
    onResolved,
  )
  const busy = state.kind === 'busy'
  return (
    <>
      <RequestView
        request={request}
        code={code}
        state={state}
        onCode={type}
        onGive={attempt}
        onDecline={() => setRefusing(true)}
      />
      <AlertDialog
        open={confirming}
        onOpenChange={setConfirming}
        title={interpolate(text.dialog.title, { name })}
        text={noticeText(name, names)}
        confirmLabel={text.dialog.confirm}
        cancelLabel={text.dialog.cancel}
        busy={busy}
        onConfirm={() => void give()}
      />
      <AlertDialog
        open={refusing}
        onOpenChange={setRefusing}
        title={interpolate(own.refuse.title, { name })}
        text={own.refuse.text}
        confirmLabel={text.card.decline}
        cancelLabel={text.dialog.cancel}
        busy={busy}
        onConfirm={() => void decline().then(() => setRefusing(false))}
      />
    </>
  )
}

function RequestRows({ requests }: { requests: readonly RecoveryRequest[] }) {
  return (
    <ul className="phn-rows">
      {requests.map((request) => (
        <li key={request.id}>
          <PhoneRow to={requestRoute(request.id)} title={requestName(request)} detail={askedOf(request)} />
        </li>
      ))}
    </ul>
  )
}

export function RecoveryView({
  recovery,
  names,
  requestId,
  listed,
  onResolved,
}: {
  recovery: Recovery
  names: readonly string[] | null
  requestId: string | null
  listed: boolean
  onResolved: (message: string) => void
}) {
  const { isHolder, key, requests } = recovery
  if (!isHolder) return <PhoneEmpty icon={LockKeyIcon} {...text.forbidden} />
  if (!key)
    return (
      <PhoneEmpty
        icon={WarningCircleIcon}
        title={text.noKey.title}
        text={text.noKey.text}
        action={<ButtonLink to={recoverySetupRoute}>{text.noKey.action}</ButtonLink>}
      />
    )
  const only = !listed && requests.length === 1 ? requests[0] : undefined
  const chosen = requestId ? requests.find(({ id }) => id === requestId) : only
  if (chosen) return <RequestScreen key={chosen.id} request={chosen} names={names} onResolved={onResolved} />
  if (requests.length === 0) return <PhoneEmpty icon={Check} {...text.none} />
  return <RequestRows requests={requests} />
}

function RecoveryBones() {
  return (
    <PhoneLoading label={text.loading}>
      <div className="phn-bones phn-form" aria-hidden="true">
        <div className="lst-who">
          <Bone className="phn-bone-photo" />
          <div>
            <Bone width="148px" height={16} />
            <Bone width="172px" height={12} />
          </div>
        </div>
        <Bone width="100%" height={13} />
        <Bone width="100%" height={88} />
        <Bone width="152px" height={14} />
        <Bone width="100%" height={72} />
      </div>
    </PhoneLoading>
  )
}

export function PhoneRecoveryPage() {
  const { resource, reload } = useReloadable(() => loadRecoveryPage)
  const [params] = useSearchParams()
  const notify = usePhoneNotice()
  const [listed, setListed] = useState(false)
  const toList = useGoBack(recoveryRoute)
  const requestId = params.get('request')
  if (resource.status === 'loading') return <RecoveryBones />
  if (isForbidden(resource)) return <PhoneEmpty icon={LockKeyIcon} {...text.forbidden} />
  if (resource.status === 'error') return <PhoneTrouble {...text.failure} onRetry={reload} />
  return (
    <RecoveryView
      {...resource.data}
      requestId={requestId}
      listed={listed}
      onResolved={(message) => {
        haptic('done')
        notify({ text: message, tone: 'ok' })
        setListed(true)
        if (requestId) toList()
        reload()
      }}
    />
  )
}
