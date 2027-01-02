import { useEffect, useRef, useState } from 'react'
import { Navigate, useNavigate } from 'react-router'
import { useResource } from '../../api/use-resource.js'
import { haptic } from '../../phone/app-bridge.js'
import { PhoneEmpty } from '../../phone/empty.js'
import { usePhoneNotice } from '../../phone/frame.js'
import { useGoBack } from '../../phone/go-back.js'
import { GrowingField } from '../../phone/growing-field.js'
import { LineField } from '../../phone/line-field.js'
import { PhoneLoading } from '../../phone/loading.js'
import { PickField } from '../../phone/pick.js'
import { PhoneGroup } from '../../phone/rows.js'
import { PhoneTrouble } from '../../phone/trouble.js'
import { PageHeader } from '../../shell/page-header.js'
import { AlertDialog } from '../../ui/alert-dialog.js'
import { Bone } from '../../ui/bone.js'
import { Button, ButtonLink } from '../../ui/button.js'
import { DatePicker } from '../../ui/date-picker.js'
import { SignOutIcon } from '../../ui/icons.js'
import { FormBones } from '../people/phone-team-form.js'
import { cancelOwnExit, loadOwnExit, type OwnAskInput, type OwnExit, sendOwnExit } from './api.js'
import { askExitRoute, exitParent, exitRoute } from './exit-routes.js'
import { ownExitMessages as t } from './messages.js'
import { CancelRequest, sentFacts, sentSummary, useOwnExitForm } from './own-exit-page.js'

export function PhoneExitForm({
  exit,
  send,
  onSent,
}: {
  exit: OwnExit
  send: (input: OwnAskInput) => Promise<unknown>
  onSent: () => void
}) {
  const f = t.form
  const form = useRef<HTMLFormElement>(null)
  const [tries, setTries] = useState(0)
  const { draft, set, problems, submit, confirmation } = useOwnExitForm({
    exit,
    send,
    onSent,
    onProblem: () => {
      haptic('wrong')
      setTries((current) => current + 1)
    },
  })
  useEffect(() => {
    if (tries === 0) return
    form.current?.querySelector('[aria-invalid="true"], [data-missing]')?.scrollIntoView({ block: 'center' })
  }, [tries])
  return (
    <form ref={form} className="phn-form" noValidate onSubmit={submit}>
      <p className="ex-lead">{f.summary}</p>
      <DatePicker
        label={f.lastDay}
        hint={f.lastDayHint}
        error={problems.lastDay}
        min={exit.today}
        max={exit.latestLastDay}
        value={draft.lastDay}
        onChange={(lastDay) => set({ lastDay })}
      />
      <PickField
        label={f.reason}
        placeholder={f.reasonPlaceholder}
        error={problems.reasonId}
        options={exit.reasons.map(({ id, name }) => ({ value: id, label: name }))}
        value={draft.reasonId}
        onChange={(reasonId) => set({ reasonId })}
      />
      <GrowingField
        label={f.comment}
        max={2000}
        value={draft.comment}
        note={<span className="e-field-hint">{f.commentHint}</span>}
        onChange={(comment) => set({ comment })}
      />
      <LineField
        label={f.email}
        type="email"
        inputMode="email"
        autoCapitalize="none"
        maxLength={254}
        hint={f.emailHint}
        error={problems.email}
        value={draft.email}
        onChange={(email) => set({ email })}
      />
      <div className="phn-send">
        <Button type="submit" variant="primary" sends>
          {f.send}
        </Button>
      </div>
      <AlertDialog {...confirmation} />
    </form>
  )
}

export function PhoneExitSent({
  ask,
  cancel,
  onCancelled,
}: {
  ask: NonNullable<OwnExit['ask']>
  cancel: () => Promise<unknown>
  onCancelled: () => void
}) {
  const facts = sentFacts(ask)
  return (
    <div className="phn-page">
      <div className="phn-intro">
        <h2>{ask.state === 'accepted' ? t.accepted.title : t.waiting.title}</h2>
        <p>{sentSummary(ask)}</p>
      </div>
      {facts.length > 0 ? (
        <PhoneGroup id="ex-sent" title={t.facts.label}>
          <dl className="ex-facts">
            {facts.map(({ label, value }) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
        </PhoneGroup>
      ) : null}
      {ask.canCancel ? (
        <div className="phn-send ex-send">
          <CancelRequest cancel={cancel} onCancelled={onCancelled} />
        </div>
      ) : null}
    </div>
  )
}

function SentBones() {
  return (
    <div className="phn-bones" aria-hidden="true">
      <div className="phn-intro">
        <Bone width="82%" height={20} />
        <Bone width="94%" height={13} />
        <Bone width="62%" height={13} />
      </div>
      <div className="phn-group-title">
        <Bone width="128px" height={16} />
      </div>
      {['58%', '24%', '36%'].map((width) => (
        <div key={width} className="phn-row">
          <span className="phn-row-text">
            <Bone width={width} height={11} />
            <Bone width="52%" height={15} />
          </span>
        </div>
      ))}
    </div>
  )
}

export function PhoneExitPage() {
  const resource = useResource(loadOwnExit)
  const notify = usePhoneNotice()
  const goBack = useGoBack(exitParent)
  if (resource.status === 'ready' && !resource.data.ask && resource.data.open)
    return <Navigate replace to={askExitRoute} />
  return (
    <>
      <PageHeader title={t.crumb} />
      {resource.status === 'loading' ? (
        <PhoneLoading label={t.loading}>
          <SentBones />
        </PhoneLoading>
      ) : resource.status === 'error' ? (
        <PhoneTrouble {...t.failure} onRetry={() => resource.retry?.()} />
      ) : resource.data.ask ? (
        <PhoneExitSent
          ask={resource.data.ask}
          cancel={cancelOwnExit}
          onCancelled={() => {
            haptic('done')
            notify({ text: t.cancelled, tone: 'ok' })
            goBack()
          }}
        />
      ) : (
        <PhoneEmpty
          icon={SignOutIcon}
          title={t.closed.title}
          text={t.closed.text}
          action={<ButtonLink to={exitParent}>{t.closed.back}</ButtonLink>}
        />
      )}
    </>
  )
}

export function PhoneAskExitPage() {
  const resource = useResource(loadOwnExit)
  const navigate = useNavigate()
  if (resource.status === 'ready' && (resource.data.ask || !resource.data.open))
    return <Navigate replace to={exitRoute} />
  return (
    <>
      <PageHeader title={t.form.title} />
      {resource.status === 'loading' ? <FormBones loading={t.loading} /> : null}
      {resource.status === 'error' ? (
        <PhoneTrouble {...t.failure} onRetry={() => resource.retry?.()} />
      ) : null}
      {resource.status === 'ready' ? (
        <PhoneExitForm
          exit={resource.data}
          send={sendOwnExit}
          onSent={() => {
            haptic('done')
            navigate(exitRoute, { replace: true })
          }}
        />
      ) : null}
    </>
  )
}
