import { Plus } from '@phosphor-icons/react'
import { useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { useResource } from '../../api/use-resource.js'
import { formatCalendarDate, interpolate } from '../../i18n/format.js'
import { haptic } from '../../phone/app-bridge.js'
import { BarSlot } from '../../phone/bar-slot.js'
import { PhoneEmpty } from '../../phone/empty.js'
import { usePhoneNotice } from '../../phone/frame.js'
import { useGoBack } from '../../phone/go-back.js'
import { GrowingField } from '../../phone/growing-field.js'
import { HelpSheet } from '../../phone/help-sheet.js'
import { LineField } from '../../phone/line-field.js'
import { PhoneLoading } from '../../phone/loading.js'
import { PickField } from '../../phone/pick.js'
import { PhoneGroup, PhoneRow } from '../../phone/rows.js'
import { PhoneTrouble } from '../../phone/trouble.js'
import { PageHeader } from '../../shell/page-header.js'
import { Bone } from '../../ui/bone.js'
import { Button, ButtonLink } from '../../ui/button.js'
import { UserPlusIcon } from '../../ui/icons.js'
import { StatusDot } from '../../ui/status-dot.js'
import { localDate } from '../admission/view.js'
import { FormBones } from '../people/phone-team-form.js'
import { useReloadable } from '../time/use-reloadable.js'
import {
  loadMyReferrals,
  type MyReferrals,
  type ReferableOpening,
  type Referral,
  type ReferralInput,
  resendLink,
} from './api.js'
import { referralMessages as t } from './messages.js'
import {
  firstName,
  isOpen,
  Progress,
  referralDots,
  referralsBase,
  stateLine,
  summaryOf,
  useReferralForm,
} from './my-referrals-page.js'

const referPath = `${referralsBase}/new`
const dayOf = (at: string) => formatCalendarDate(localDate(at))

export function phoneStateLine(referral: Referral): string {
  const state = stateLine(referral, dayOf)
  if (referral.state === 'invited' && referral.linkSentAt)
    return interpolate(t.phone.linkSent, { state, date: dayOf(referral.linkSentAt) })
  if (referral.state === 'active' && referral.at)
    return interpolate(t.phone.since, { state, date: dayOf(referral.at) })
  return state
}

type Resend = (referral: Referral) => Promise<void>

function ReferralRow({ referral, resend }: { referral: Referral; resend: Resend }) {
  const [busy, setBusy] = useState(false)
  return (
    <div className="phn-row rf-row">
      <div className="phn-row-text is-whole">
        <h3 className="phn-row-title">{referral.name}</h3>
        <p className="phn-row-detail">
          {interpolate(t.phone.referredOn, {
            title: referral.openingTitle,
            date: dayOf(referral.invitedAt),
          })}
        </p>
        {isOpen(referral) ? <Progress step={referral.step} steps={referral.steps} /> : null}
        <p className="phn-row-detail">
          <StatusDot status={referralDots[referral.state]} />
          <span>{phoneStateLine(referral)}</span>
        </p>
        {referral.state === 'stopped' && referral.feedbackSent ? (
          <p className="phn-row-detail">{t.feedbackSent}</p>
        ) : null}
        {referral.state === 'invited' ? (
          <Button
            variant="tertiary"
            className="rf-resend"
            sends
            disabled={busy}
            onClick={() => {
              setBusy(true)
              void resend(referral).finally(() => setBusy(false))
            }}
          >
            {busy ? t.resending : t.resend}
          </Button>
        ) : null}
      </div>
    </div>
  )
}

function Referrals({ referrals, resend }: { referrals: readonly Referral[]; resend: Resend }) {
  return (
    <ul className="phn-rows">
      {referrals.map((referral) => (
        <li key={referral.id}>
          <ReferralRow referral={referral} resend={resend} />
        </li>
      ))}
    </ul>
  )
}

function Openings({ openings }: { openings: readonly ReferableOpening[] }) {
  return (
    <PhoneGroup id="rf-openings" title={t.side.openings} count={openings.length || undefined}>
      {openings.length === 0 ? (
        <p className="mbr-none">{t.side.noOpenings}</p>
      ) : (
        <ul className="phn-rows">
          {openings.map(({ id, title, teamName }) => (
            <li key={id}>
              <PhoneRow
                title={title}
                detail={teamName}
                whole
                to={`${referPath}?opening=${encodeURIComponent(id)}`}
              />
            </li>
          ))}
        </ul>
      )}
    </PhoneGroup>
  )
}

export function PhoneReferralsView({
  data: { referrals, openings },
  resend,
}: {
  data: MyReferrals
  resend: Resend
}) {
  const open = referrals.filter(isOpen)
  const closed = referrals.filter((referral) => !isOpen(referral))
  const summary = summaryOf(referrals)
  const help = <HelpSheet label={t.side.follow} text={t.side.followText} />
  if (referrals.length === 0) {
    return (
      <>
        <PhoneEmpty
          icon={UserPlusIcon}
          title={t.empty.title}
          text={t.empty.text}
          action={<ButtonLink to={referPath}>{t.refer}</ButtonLink>}
        />
        <Openings openings={openings} />
      </>
    )
  }
  return (
    <>
      <p className="phn-summary">
        <b>{summary.active}</b>
        {summary.total}
      </p>
      {open.length > 0 ? (
        <PhoneGroup id="rf-open" title={t.groups.open} count={open.length} aside={help}>
          <Referrals referrals={open} resend={resend} />
        </PhoneGroup>
      ) : null}
      {closed.length > 0 ? (
        <PhoneGroup
          id="rf-closed"
          title={t.groups.closed}
          count={closed.length}
          aside={open.length === 0 ? help : null}
        >
          <Referrals referrals={closed} resend={resend} />
        </PhoneGroup>
      ) : null}
      <Openings openings={openings} />
    </>
  )
}

function ReferralsBones() {
  return (
    <div className="phn-bones" aria-hidden="true">
      <div className="phn-summary">
        <Bone width="82%" height={16} />
      </div>
      <div className="phn-group-title">
        <Bone width="116px" height={16} />
      </div>
      {['38%', '46%', '42%'].map((width) => (
        <div key={width} className="phn-row">
          <span className="phn-row-text">
            <Bone width={width} height={15} />
            <Bone width="64%" height={11} />
            <Bone width="100%" height={4} />
            <Bone width="52%" height={11} />
          </span>
        </div>
      ))}
    </div>
  )
}

export function PhoneReferralsPage() {
  const notify = usePhoneNotice()
  const { resource, reload } = useReloadable(() => loadMyReferrals)
  const resend: Resend = async (referral) => {
    haptic('tap')
    try {
      await resendLink(referral.id)
      haptic('done')
      notify({ text: interpolate(t.resent, { name: firstName(referral.name) }), tone: 'ok' })
      reload()
    } catch {
      haptic('wrong')
      notify({ text: t.resendFailed, tone: 'risk' })
    }
  }
  return (
    <>
      <PageHeader title={t.title} />
      <BarSlot>
        <Link className="phn-glass" to={referPath} aria-label={t.refer}>
          <Plus weight="bold" aria-hidden="true" />
        </Link>
      </BarSlot>
      {resource.status === 'ready' ? (
        <PhoneReferralsView data={resource.data} resend={resend} />
      ) : resource.status === 'error' ? (
        <PhoneTrouble {...t.failure} onRetry={() => resource.retry?.()} />
      ) : (
        <PhoneLoading label={t.loading}>
          <ReferralsBones />
        </PhoneLoading>
      )}
    </>
  )
}

export function PhoneReferralForm({
  openings,
  openingId,
  onSent,
  send,
}: {
  openings: readonly ReferableOpening[]
  openingId: string | null
  onSent: (referral: Referral) => void
  send?: (input: ReferralInput) => Promise<Referral>
}) {
  const f = t.form
  const form = useRef<HTMLFormElement>(null)
  const [tries, setTries] = useState(0)
  const { input, set, errors, failure, sending, submit, sendLabel } = useReferralForm({
    openings,
    openingId,
    onSent,
    send,
    onProblem: () => {
      haptic('wrong')
      setTries((current) => current + 1)
    },
  })
  useEffect(() => {
    if (tries === 0) return
    form.current?.querySelector('[data-missing], [aria-invalid="true"]')?.scrollIntoView({ block: 'center' })
  }, [tries])
  return (
    <form
      ref={form}
      className="phn-form"
      noValidate
      onSubmit={(event) => {
        event.preventDefault()
        if (!sending) void submit(event)
      }}
    >
      <PickField
        label={f.opening}
        placeholder={f.openingPlaceholder}
        options={openings.map(({ id, title }) => ({ value: id, label: title }))}
        value={input.openingId || null}
        error={errors.openingId}
        onChange={set('openingId')}
      />
      <LineField
        label={f.name}
        maxLength={300}
        value={input.name}
        error={errors.name}
        onChange={set('name')}
      />
      <LineField
        label={f.email}
        type="email"
        inputMode="email"
        autoCapitalize="none"
        maxLength={200}
        value={input.email}
        hint={f.emailHint}
        error={errors.email}
        onChange={set('email')}
      />
      <LineField
        label={f.linkedin}
        inputMode="url"
        autoCapitalize="none"
        maxLength={300}
        value={input.linkedinUrl ?? ''}
        placeholder={f.linkedinPlaceholder}
        onChange={set('linkedinUrl')}
      />
      <GrowingField
        label={f.note}
        max={1000}
        value={input.note ?? ''}
        note={<span className="e-field-hint">{f.noteHint}</span>}
        onChange={set('note')}
      />
      <p className="phn-form-note">{f.description}</p>
      <div className="phn-send">
        {failure ? (
          <p className="e-field-error" role="alert">
            {failure}
          </p>
        ) : null}
        <Button type="submit" variant="primary" sends disabled={sending}>
          {sendLabel}
        </Button>
      </div>
    </form>
  )
}

export function PhoneReferPage() {
  const notify = usePhoneNotice()
  const goBack = useGoBack(referralsBase)
  const [params] = useSearchParams()
  const resource = useResource(loadMyReferrals)
  const openings = resource.status === 'ready' ? resource.data.openings : []
  return (
    <>
      <PageHeader title={t.form.title} />
      {resource.status === 'loading' ? <FormBones loading={t.loading} /> : null}
      {resource.status === 'error' ? (
        <PhoneTrouble {...t.failure} onRetry={() => resource.retry?.()} />
      ) : null}
      {resource.status === 'ready' && openings.length === 0 ? (
        <PhoneEmpty icon={UserPlusIcon} title={t.side.noOpenings} text={t.phone.noOpeningsText} />
      ) : null}
      {openings.length > 0 ? (
        <PhoneReferralForm
          openings={openings}
          openingId={openings.find(({ id }) => id === params.get('opening'))?.id ?? null}
          onSent={(referral) => {
            haptic('done')
            notify({ text: interpolate(t.form.sent, { name: firstName(referral.name) }), tone: 'ok' })
            goBack()
          }}
        />
      ) : null}
    </>
  )
}
