import { CaretRight, Check, type Icon } from '@phosphor-icons/react'
import { type FormEvent, type ReactNode, useEffect } from 'react'
import { Link } from 'react-router'
import { formatCalendarDate, interpolate, plural } from '../../i18n/format.js'
import { haptic } from '../../phone/app-bridge.js'
import { PhoneEmpty } from '../../phone/empty.js'
import { usePhoneNotice } from '../../phone/frame.js'
import { useGoBack } from '../../phone/go-back.js'
import { LineField } from '../../phone/line-field.js'
import { PhoneLoading } from '../../phone/loading.js'
import { PhoneTrouble } from '../../phone/trouble.js'
import { useSession } from '../../session/session-context.js'
import { Bone } from '../../ui/bone.js'
import { Button } from '../../ui/button.js'
import { HoldNote } from '../../ui/hold.js'
import { ClockIcon, KeyIcon, LockKeyIcon, ShieldWarningIcon } from '../../ui/icons.js'
import type { PersonBrief } from './api.js'
import type { KeyStatus, Recovery } from './e2e-api.js'
import { inboxRoute, recoverRoute, recoveryRoute, recoverySetupRoute } from './listening-routes.js'
import { listeningMessages } from './messages.js'
import type { useVaultData } from './use-vault.js'
import {
  digitsOnly,
  holderNoticeOf,
  holderWorkOf,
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
import { useVaultSession, type VaultSession } from './vault-session.js'
import { dayOf, hourOf } from './view.js'
import './phone-listening.css'

const text = listeningMessages.vault

function Intro({ icon: IconComponent, title, lead }: { icon?: Icon; title: string; lead: string }) {
  return (
    <div className="lst-intro">
      {IconComponent ? <IconComponent weight="bold" aria-hidden="true" /> : null}
      <h2>{title}</h2>
      <p>{lead}</p>
    </div>
  )
}

function FormError({ children }: { children: string | null }) {
  if (!children) return null
  return (
    <p className="e-field-error" role="alert">
      {children}
    </p>
  )
}

function PinField({
  label,
  hint,
  error,
  value,
  onChange,
}: {
  label: string
  hint?: string
  error?: string | null
  value: string
  onChange: (value: string) => void
}) {
  return (
    <LineField
      type="password"
      inputMode="numeric"
      maxLength={PIN_LENGTH}
      label={label}
      hint={hint}
      error={error ?? undefined}
      value={value}
      onChange={(typed) => onChange(digitsOnly(typed))}
    />
  )
}

export function HolderLink({ recovery }: { recovery: Recovery | null }) {
  const work = holderWorkOf(recovery)
  if (!work) return null
  return (
    <Link className="lst-holder" to={work.waits ? recoveryRoute : recoverySetupRoute}>
      <span>
        {work.text}
        <b>{work.action}</b>
      </span>
      <CaretRight className="phn-row-go" weight="bold" aria-hidden="true" />
    </Link>
  )
}

export function UnlockView({
  way,
  secret,
  busy,
  problem,
  recovery,
  onSecret,
  onSubmit,
}: {
  way: UnlockWay
  secret: string
  busy: boolean
  problem: UnlockProblem | null
  recovery: Recovery | null
  onSecret: (value: string) => void
  onSubmit: () => void
}) {
  const errors = unlockErrorsOf(problem, way)
  return (
    <form
      className="phn-form"
      noValidate
      onSubmit={(event: FormEvent) => {
        event.preventDefault()
        if (!busy) onSubmit()
      }}
    >
      {problem === 'mismatch' ? (
        <div className="lst-alert" role="alert">
          <ShieldWarningIcon weight="bold" aria-hidden="true" />
          <p>
            <b>{text.unlock.mismatchTitle}</b>
            {text.unlock.mismatchText}
          </p>
        </div>
      ) : null}
      <Intro
        icon={LockKeyIcon}
        title={text.unlock.title}
        lead={way === 'pin' ? text.unlock.lead : text.unlock.phraseLead}
      />
      {way === 'pin' ? (
        <PinField label={text.unlock.pinLabel} error={errors.field} value={secret} onChange={onSecret} />
      ) : (
        <LineField
          type="password"
          label={text.unlock.phraseLabel}
          error={errors.field ?? undefined}
          value={secret}
          onChange={onSecret}
        />
      )}
      <p className="lst-link">
        <Link to={recoverRoute}>{text.unlock.forgot}</Link>
      </p>
      <HolderLink recovery={recovery} />
      <div className="phn-send">
        <FormError>{errors.form}</FormError>
        <Button type="submit" variant="primary" disabled={busy}>
          <KeyIcon weight="bold" aria-hidden="true" />
          {busy ? text.unlock.busy : text.unlock.submit}
        </Button>
      </div>
    </form>
  )
}

function UnlockScreen({ status, recovery }: { status: KeyStatus; recovery: Recovery | null }) {
  const { way, secret, busy, problem, submit, type } = useUnlock(status)
  useEffect(() => {
    if (problem) haptic('wrong')
  }, [problem])
  return (
    <UnlockView
      way={way}
      secret={secret}
      busy={busy}
      problem={problem}
      recovery={recovery}
      onSecret={type}
      onSubmit={() => void submit()}
    />
  )
}

function SetupSteps({ registered, device }: { registered: boolean; device: string }) {
  return (
    <ol className="lst-steps" aria-label={text.setup.stepsLabel}>
      <li className={registered ? 'is-done' : undefined} aria-current={registered ? undefined : 'step'}>
        <span aria-hidden="true">{registered ? <Check weight="bold" /> : 1}</span>
        <p>
          <b>{registered ? text.setup.deviceDone : text.setup.deviceStep}</b>
          {registered ? device : text.setup.deviceHint}
        </p>
      </li>
      <li aria-current={registered ? 'step' : undefined}>
        <span aria-hidden="true">2</span>
        <p>
          <b>{text.setup.pinStep}</b>
          {text.setup.pinHint}
        </p>
      </li>
    </ol>
  )
}

function SetupScreen({
  purpose,
  holder,
  recoveryReady,
  onDone,
}: {
  purpose: SetupPurpose
  holder: PersonBrief | null
  recoveryReady: boolean
  onDone: () => void
}) {
  const { person } = useSession()
  const setup = useKeySetup({ purpose, holder, person: { id: person.id, name: person.name }, onDone })
  const { phase, problem, problemText } = setup
  useEffect(() => {
    if (problem) haptic('wrong')
  }, [problem])
  const recover = purpose === 'recover'
  if (recover && !holder)
    return <PhoneEmpty icon={KeyIcon} title={text.recover.title} text={text.recover.leadNoName} />
  if (phase === 'unsupported')
    return (
      <div className="phn-form">
        <Intro icon={KeyIcon} title={text.setup.unsupportedTitle} lead={text.setup.unsupportedLead} />
        <p className="phn-form-note" role="status">
          {setup.copied === 'done' ? text.setup.addressCopied : null}
          {setup.copied === 'failed' ? text.setup.addressFailed : null}
        </p>
        <div className="phn-send lst-two">
          <Button variant="primary" onClick={setup.startPhrase}>
            {text.setup.withPhrase}
          </Button>
          <Button onClick={() => void setup.copyAddress()}>{text.setup.otherBrowser}</Button>
        </div>
      </div>
    )
  const short = problem === 'pinShort' || problem === 'phraseShort' ? problemText : null
  const mismatch = problem === 'pinMismatch' || problem === 'phraseMismatch' ? problemText : null
  const submit = () => {
    if (phase === 'device') void setup.registerDevice()
    else if (phase === 'pin') setup.submitPin()
    else setup.submitPhrase()
  }
  return (
    <form
      className="phn-form"
      noValidate
      onSubmit={(event: FormEvent) => {
        event.preventDefault()
        if (!setup.busy) submit()
      }}
    >
      {phase === 'phrase' ? (
        <>
          <Intro title={text.setup.phraseTitle} lead={text.setup.phraseLead} />
          <LineField
            type="password"
            label={text.setup.phraseLabel}
            error={short ?? undefined}
            value={setup.first}
            onChange={setup.typeFirst}
          />
          <LineField
            type="password"
            label={text.setup.phraseRepeat}
            error={mismatch ?? undefined}
            value={setup.second}
            onChange={setup.typeSecond}
          />
        </>
      ) : (
        <>
          <Intro title={setup.title} lead={setup.lead} />
          <SetupSteps registered={phase === 'pin'} device={setup.device} />
        </>
      )}
      {phase === 'pin' ? (
        <>
          <PinField
            label={text.setup.pinLabel}
            error={short}
            value={setup.first}
            onChange={setup.typeFirst}
          />
          <PinField
            label={text.setup.pinRepeat}
            error={mismatch}
            value={setup.second}
            onChange={setup.typeSecond}
          />
        </>
      ) : null}
      <p className="phn-form-note">{recover ? text.recover.note : holderNoticeOf(holder, recoveryReady)}</p>
      <div className="phn-send lst-two">
        <FormError>{short || mismatch ? null : problemText}</FormError>
        {phase === 'device' ? (
          <Button type="submit" variant="primary" disabled={setup.busy}>
            <KeyIcon weight="bold" aria-hidden="true" />
            {setup.busy ? text.setup.deviceBusy : text.setup.deviceButton}
          </Button>
        ) : (
          <>
            <HoldNote />
            <Button type="submit" variant="primary" className="lst-long" sends disabled={setup.busy}>
              {setup.busy ? setup.busyLabel : setup.submitLabel}
            </Button>
          </>
        )}
        {phase === 'phrase' ? (
          <Button disabled={setup.busy} onClick={setup.leavePhrase}>
            {text.setup.back}
          </Button>
        ) : null}
      </div>
    </form>
  )
}

export function PendingView({
  sentAt,
  holder,
  busy,
  failed,
  onCancel,
}: {
  sentAt: string
  holder: PersonBrief | null
  busy: boolean
  failed: boolean
  onCancel: () => void
}) {
  return (
    <div className="phn-form">
      <Intro
        icon={ClockIcon}
        title={text.pending.title}
        lead={holder ? interpolate(text.pending.text, { name: holder.name }) : text.pending.textNoName}
      />
      <p className="phn-form-note">
        {interpolate(text.pending.sent, { date: formatCalendarDate(dayOf(sentAt)), time: hourOf(sentAt) })}
      </p>
      <div className="phn-send">
        <FormError>{failed ? text.pending.failed : null}</FormError>
        <HoldNote />
        <Button sends disabled={busy} onClick={onCancel}>
          {busy ? text.pending.cancelling : text.pending.cancel}
        </Button>
      </div>
    </div>
  )
}

function PendingScreen({
  request,
  holder,
  onChanged,
}: {
  request: NonNullable<KeyStatus['request']>
  holder: PersonBrief | null
  onChanged: () => void
}) {
  const { busy, failed, cancel } = useCancelRecovery(request.id, onChanged)
  return (
    <PendingView
      sentAt={request.createdAt}
      holder={holder}
      busy={busy}
      failed={failed}
      onCancel={() => void cancel()}
    />
  )
}

function Gate({
  status,
  recovery,
  recovering,
  onChanged,
}: {
  status: KeyStatus
  recovery: Recovery | null
  recovering: boolean
  onChanged: () => void
}) {
  const goBack = useGoBack(inboxRoute)
  const holder = recovery?.holder ?? null
  const recoveryReady = Boolean(recovery?.key)
  if (status.request) return <PendingScreen request={status.request} holder={holder} onChanged={onChanged} />
  if (status.key && !recovering) return <UnlockScreen status={status} recovery={recovery} />
  return (
    <SetupScreen
      purpose={status.key ? 'recover' : 'create'}
      holder={holder}
      recoveryReady={recoveryReady}
      onDone={() => {
        haptic('done')
        onChanged()
        if (status.key) goBack()
      }}
    />
  )
}

function GateBones() {
  return (
    <PhoneLoading label={text.loading}>
      <div className="phn-bones phn-form" aria-hidden="true">
        <div className="lst-intro">
          <Bone width="28px" height={28} />
          <Bone width="232px" height={18} />
          <Bone width="100%" height={13} />
          <Bone width="62%" height={13} />
        </div>
        <Bone width="32px" height={14} />
        <Bone width="100%" height={48} />
      </div>
    </PhoneLoading>
  )
}

function Sharing({ session }: { session: VaultSession }) {
  const shared = useShared(session)
  const notify = usePhoneNotice()
  useEffect(() => {
    if (shared > 0) notify({ text: plural(shared, text.unlock.shared), tone: 'ok' })
  }, [shared, notify])
  return null
}

export function PhoneVault({
  vault: { resource, reload },
  recovering = false,
  children,
}: {
  vault: ReturnType<typeof useVaultData>
  recovering?: boolean
  children: ReactNode
}) {
  const session = useVaultSession()
  if (session)
    return (
      <>
        <Sharing session={session} />
        {children}
      </>
    )
  if (resource.status === 'loading') return <GateBones />
  if (resource.status === 'error') return <PhoneTrouble {...text.failure} onRetry={reload} />
  const { status, recovery } = resource.data
  if (!status) return children
  return <Gate status={status} recovery={recovery} recovering={recovering} onChanged={reload} />
}
