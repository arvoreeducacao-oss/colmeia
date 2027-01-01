import { CaretRight, ChatCircleText, Eye, Microphone } from '@phosphor-icons/react'
import { type FormEvent, useId, useState } from 'react'
import { Link, Navigate, useParams, useSearchParams } from 'react-router'
import { announceChange, useResource } from '../../api/use-resource.js'
import { interpolate } from '../../i18n/format.js'
import { haptic } from '../../phone/app-bridge.js'
import { PhoneEmpty } from '../../phone/empty.js'
import { usePhoneNotice } from '../../phone/frame.js'
import { useGoBack } from '../../phone/go-back.js'
import { PhoneGroup } from '../../phone/rows.js'
import { PhoneTrouble } from '../../phone/trouble.js'
import { useSession } from '../../session/session-context.js'
import { PageHeader } from '../../shell/page-header.js'
import { AiMark } from '../../ui/ai.js'
import { useAutoGrow } from '../../ui/auto-grow.js'
import { Avatar } from '../../ui/avatar.js'
import { Bone } from '../../ui/bone.js'
import { Button, ButtonLink } from '../../ui/button.js'
import { Textarea } from '../../ui/input.js'
import { type Edit, type FeedbackItem, loadMine } from './api.js'
import { editOf } from './feedback-item-page.js'
import { adjustRoute, feedbackRoute, itemRoute } from './feedback-routes.js'
import { feedbackMessages } from './messages.js'
import { type Answer, useDecision } from './phone-decision.js'
import { finalReaders, isLate, originLine } from './phone-feedback-state.js'
import { findItem, readByText, type Tab, tabIds, whenText } from './view.js'

const t = feedbackMessages.item
const own = feedbackMessages.phone
const parts = ['situation', 'behavior', 'impact'] as const
const longest = { text: 2000, part: 800 }

function GrowingField({
  label,
  value,
  max,
  onChange,
}: {
  label: string
  value: string
  max: number
  onChange: (value: string) => void
}) {
  const id = useId()
  const ref = useAutoGrow(value)
  return (
    <label className="e-field" htmlFor={id}>
      <span className="e-label">{label}</span>
      <Textarea
        ref={ref}
        id={id}
        rows={3}
        maxLength={max}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
    </label>
  )
}

export function AdjustForm({
  item,
  onDecide,
}: {
  item: FeedbackItem
  onDecide: (answer: Answer, edit?: Edit) => Promise<void>
}) {
  const [text, setText] = useState(item.text ?? '')
  const [sbi, setSbi] = useState(item.sbi)
  const [before, setBefore] = useState<string | null>(null)
  const [busy, setBusy] = useState<Answer | null>(null)
  const [failed, setFailed] = useState(false)
  const complete = sbi ? parts.every((part) => sbi[part].trim()) : text.trim().length > 0
  const offers = item.suggestion !== null && before === null && text !== item.suggestion
  const run = async (answer: Answer) => {
    if (busy) return
    setBusy(answer)
    setFailed(false)
    try {
      await onDecide(answer, answer === 'confirm' ? editOf(item, text, sbi) : undefined)
    } catch {
      haptic('wrong')
      setFailed(true)
      setBusy(null)
    }
  }
  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (complete) void run('confirm')
  }
  return (
    <form className="phn-form fk-adjust" noValidate onSubmit={submit}>
      <p className="fk-origin">
        {interpolate(own.origin, { name: item.receiver.name, when: whenText(item) })}
      </p>
      {sbi ? (
        parts.map((part) => (
          <GrowingField
            key={part}
            label={t[part]}
            value={sbi[part]}
            max={longest.part}
            onChange={(value) => setSbi({ ...sbi, [part]: value })}
          />
        ))
      ) : (
        <GrowingField label={t.text} value={text} max={longest.text} onChange={setText} />
      )}
      {before === null ? null : (
        <Button
          variant="tertiary"
          className="fk-link"
          onClick={() => {
            haptic('tap')
            setText(before)
            setBefore(null)
          }}
        >
          {own.own}
        </Button>
      )}
      {offers ? (
        <section className="fk-clearer" aria-labelledby="fk-clearer">
          <h2 id="fk-clearer">
            <AiMark />
            {t.clearer}
          </h2>
          <p className="e-copyable">{item.suggestion}</p>
          <Button
            onClick={() => {
              haptic('pick')
              setBefore(text)
              setText(item.suggestion ?? '')
            }}
          >
            {t.use}
          </Button>
        </section>
      ) : null}
      <p className="phn-form-note">
        {[offers ? t.onlyYou : '', finalReaders(item)].filter(Boolean).join(' ')}
      </p>
      <Button
        variant="tertiary"
        className="fk-link"
        aria-busy={busy === 'refuse'}
        onClick={() => void run('refuse')}
      >
        {item.source === 'heard' ? feedbackMessages.waiting.refuse : feedbackMessages.waiting.discard}
      </Button>
      <div className="phn-send">
        {failed ? (
          <p className="e-field-error" role="alert">
            {feedbackMessages.waiting.failed}
          </p>
        ) : null}
        <Button type="submit" variant="primary" disabled={!complete} aria-busy={busy === 'confirm'}>
          {busy === 'confirm' ? t.busy : t.confirm}
        </Button>
      </div>
    </form>
  )
}

export function ReadFeedback({ item, tab, viewerId }: { item: FeedbackItem; tab: Tab; viewerId: string }) {
  const received = tab === 'received'
  const person = received ? item.giver : item.receiver
  return (
    <article>
      <header className="fk-head">
        <Avatar name={person.name} personId={person.id} size="lg" />
        <div>
          <h2>{interpolate(received ? t.crumbFrom : t.crumbTo, { name: person.name })}</h2>
          <p>{originLine(item, tab, viewerId)}</p>
        </div>
      </header>
      {item.sbi ? (
        <dl className="fk-parts">
          {parts.map((part) => (
            <div key={part}>
              <dt>{t[part]}</dt>
              <dd className="e-copyable">{item.sbi?.[part]}</dd>
            </div>
          ))}
        </dl>
      ) : (
        <p className="fk-text e-copyable">{item.text}</p>
      )}
      <PhoneGroup id="fk-readers" title={t.readers}>
        <p className="fk-readers">
          <Eye weight="bold" aria-hidden="true" />
          {readByText(item, tab)}
        </p>
        {item.conversationId ? (
          <Link className="phn-row fk-talk" to={`/me/conversations/${item.conversationId}`}>
            <Microphone weight="bold" aria-hidden="true" />
            <span className="phn-row-text">
              <span className="phn-row-title">{t.conversation}</span>
              <span className="phn-row-detail">{own.talk}</span>
            </span>
            <CaretRight className="phn-row-go" weight="bold" aria-hidden="true" />
          </Link>
        ) : null}
      </PhoneGroup>
    </article>
  )
}

function ItemBones() {
  return (
    <div role="status" aria-live="polite" aria-busy="true">
      <span className="e-visually-hidden">{feedbackMessages.loading}</span>
      <div className="phn-bones" aria-hidden="true">
        <div className="fk-head">
          <Bone className="fk-bone-photo" round />
          <div>
            <Bone width="168px" height={18} />
            <Bone width="120px" height={12} />
          </div>
        </div>
        <div className="fk-text">
          <Bone width="100%" height={13} />
          <Bone width="94%" height={13} />
          <Bone width="62%" height={13} />
        </div>
      </div>
    </div>
  )
}

function Missing() {
  return (
    <PhoneEmpty
      icon={ChatCircleText}
      title={t.missingTitle}
      text={t.missingText}
      action={<ButtonLink to={feedbackRoute}>{t.back}</ButtonLink>}
    />
  )
}

export function PhoneFeedbackItemPage() {
  const { feedbackId = '' } = useParams()
  const session = useSession()
  const [params] = useSearchParams()
  const resource = useResource(loadMine)
  const wanted = tabIds.find((tab) => tab === params.get('in'))
  const found = resource.status === 'ready' ? findItem(resource.data, feedbackId, wanted) : null
  if (found?.role === 'waiting') return <Navigate replace to={adjustRoute(feedbackId)} />
  return (
    <>
      <PageHeader title={feedbackMessages.title} />
      {resource.status === 'loading' ? <ItemBones /> : null}
      {resource.status === 'error' ? (
        <PhoneTrouble {...feedbackMessages.failure} onRetry={() => resource.retry?.()} />
      ) : null}
      {resource.status === 'ready' && !found ? <Missing /> : null}
      {found ? <ReadFeedback item={found.item} tab={found.role} viewerId={session.person.id} /> : null}
    </>
  )
}

export function PhoneAdjustPage() {
  const { feedbackId = '' } = useParams()
  const notify = usePhoneNotice()
  const goBack = useGoBack(feedbackRoute)
  const resource = useResource(loadMine)
  const decideOn = useDecision()
  const found = resource.status === 'ready' ? findItem(resource.data, feedbackId) : null
  if (found && found.role !== 'waiting') return <Navigate replace to={itemRoute(feedbackId, found.role)} />
  return (
    <>
      <PageHeader title={own.adjust} />
      {resource.status === 'loading' ? <ItemBones /> : null}
      {resource.status === 'error' ? (
        <PhoneTrouble {...feedbackMessages.failure} onRetry={() => resource.retry?.()} />
      ) : null}
      {resource.status === 'ready' && !found ? <Missing /> : null}
      {found ? (
        <AdjustForm
          item={found.item}
          onDecide={async (answer, edit) => {
            try {
              await decideOn(found.item, answer, edit)
            } catch (error) {
              if (!isLate(error)) throw error
              haptic('wrong')
              notify({ tone: 'warn', text: own.late })
              announceChange()
            }
            goBack()
          }}
        />
      ) : null}
    </>
  )
}
