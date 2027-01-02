import { useState } from 'react'
import { Link } from 'react-router'
import { joinNames, MAX_REPORT_LENGTH, pageText } from '../../../../src/listening/public.js'
import { useResource } from '../../api/use-resource.js'
import { followRoute, shownAddress } from '../../app/no-trace.js'
import { interpolate } from '../../i18n/format.js'
import { haptic } from '../../phone/app-bridge.js'
import { PhoneEmpty } from '../../phone/empty.js'
import { useGoBack } from '../../phone/go-back.js'
import { GrowingField } from '../../phone/growing-field.js'
import { HelpSheet } from '../../phone/help-sheet.js'
import { PhoneLoading } from '../../phone/loading.js'
import { OpenFrame } from '../../phone/open-frame.js'
import { PhoneTrouble } from '../../phone/trouble.js'
import { Bone } from '../../ui/bone.js'
import { Button } from '../../ui/button.js'
import { Checkbox } from '../../ui/checkbox.js'
import { CopyButton } from '../../ui/copy-button.js'
import { EnvelopeSimpleIcon, ShieldCheckIcon } from '../../ui/icons.js'
import { type Codes, loadReaders, type Reader, sendReport, TellError } from './tell-api.js'
import { LeaveGuard, useLeaveGuard } from './tell-guard.js'
import { tellMessages } from './tell-messages.js'
import './tell.css'

const t = tellMessages

function FollowLink() {
  return (
    <p className="rpt-follow">
      <Link to={followRoute} mask={shownAddress}>
        {pageText.follow}
      </Link>
    </p>
  )
}

export function TellBones() {
  return (
    <PhoneLoading label={t.loading}>
      <div className="phn-bones" aria-hidden="true">
        <div className="phn-intro">
          <Bone width="88%" height={20} />
          <Bone width="96%" height={14} />
          <Bone width="72%" height={14} />
        </div>
        <div className="phn-form">
          <Bone width="100%" height={84} />
          <Bone width="40%" height={14} />
          <Bone width="100%" height={176} />
        </div>
      </div>
    </PhoneLoading>
  )
}

export function TellForm({
  readers,
  text,
  hidden,
  busy,
  error,
  onText,
  onHidden,
  onSend,
}: {
  readers: readonly Reader[]
  text: string
  hidden: readonly string[]
  busy: boolean
  error: string | null
  onText: (text: string) => void
  onHidden: (hidden: readonly string[]) => void
  onSend: () => void
}) {
  const nobody = hidden.length >= readers.length
  const names = joinNames(readers.map(({ name }) => name))
  return (
    <>
      <div className="phn-intro">
        <h2>{pageText.prompt}</h2>
        <p>{pageText.readers(names, readers.length)}</p>
      </div>
      <form
        className="phn-form"
        onSubmit={(event) => {
          event.preventDefault()
          onSend()
        }}
      >
        <p className="rpt-open">
          <ShieldCheckIcon weight="bold" aria-hidden="true" />
          <span>{pageText.anonymous}</span>
        </p>
        <div className="rpt-text">
          <GrowingField
            label={pageText.textLabel}
            value={text}
            max={MAX_REPORT_LENGTH}
            placeholder={pageText.textHint}
            onChange={onText}
          />
        </div>
        {readers.length > 1 ? (
          <div className="rpt-hide">
            <h2>
              {t.hide.title}
              <HelpSheet label={t.hide.label} text={t.hide.help} />
            </h2>
            {readers.map(({ id, name }) => (
              <Checkbox
                key={id}
                checked={hidden.includes(id)}
                onChange={(checked) =>
                  onHidden(checked ? [...hidden, id] : hidden.filter((other) => other !== id))
                }
              >
                {interpolate(t.hide.person, { name })}
              </Checkbox>
            ))}
            {nobody ? (
              <p className="e-field-error" role="alert">
                {pageText.keepOne}
              </p>
            ) : null}
          </div>
        ) : null}
        <FollowLink />
        <div className="phn-send">
          {error ? (
            <p className="e-field-error" role="alert">
              {error}
            </p>
          ) : null}
          <Button type="submit" variant="primary" sends disabled={busy || nobody || text.trim() === ''}>
            {pageText.send}
          </Button>
        </div>
      </form>
    </>
  )
}

export function KeepCodes({ codes, onKept }: { codes: Codes; onKept: () => void }) {
  return (
    <>
      <div className="phn-intro">
        <h2>{pageText.keepTitle}</h2>
        <p>{pageText.keepReason}</p>
      </div>
      <div className="phn-form">
        <dl className="rpt-codes">
          <dt>{pageText.protocol}</dt>
          <dd className="e-copyable">{codes.protocol}</dd>
          <dt>{pageText.key}</dt>
          <dd className="e-copyable">{codes.key}</dd>
        </dl>
        <div className="rpt-copy">
          <CopyButton
            value={interpolate(t.copy.value, codes)}
            label={t.copy.label}
            copiedLabel={t.copy.done}
            failedLabel={t.copy.failed}
            onCopied={() => haptic('pick')}
          />
        </div>
        <div className="phn-send">
          <Button variant="primary" onClick={onKept}>
            {t.kept}
          </Button>
        </div>
      </div>
    </>
  )
}

const messageOf = (error: unknown) => {
  const code = error instanceof TellError ? error.code : null
  if (code === 'keep_one') return pageText.keepOne
  if (code === 'empty') return pageText.empty
  if (code === 'no_recipients') return pageText.noRecipients
  return t.sendFailed
}

export function TellPage() {
  const readers = useResource(loadReaders)
  const [text, setText] = useState('')
  const [hidden, setHidden] = useState<readonly string[]>([])
  const [codes, setCodes] = useState<Codes | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const leave = useGoBack('/me')
  const { blocker, allow } = useLeaveGuard(codes !== null || text.trim() !== '')

  const send = async () => {
    setBusy(true)
    setError(null)
    try {
      const sent = await sendReport(text.trim(), hidden)
      haptic('done')
      setCodes(sent)
      setText('')
      window.scrollTo({ top: 0 })
    } catch (caught) {
      haptic('wrong')
      setError(messageOf(caught))
    } finally {
      setBusy(false)
    }
  }

  return (
    <OpenFrame title={codes ? pageText.sentTitle : pageText.title} closes onBack={leave}>
      {codes ? (
        <KeepCodes
          codes={codes}
          onKept={() => {
            allow()
            leave()
          }}
        />
      ) : readers.status === 'loading' ? (
        <TellBones />
      ) : readers.status === 'error' ? (
        <PhoneTrouble {...t.failure} onRetry={() => readers.retry?.()} />
      ) : readers.data.length === 0 ? (
        <>
          <PhoneEmpty icon={EnvelopeSimpleIcon} title={pageText.title} text={pageText.noRecipients} />
          <FollowLink />
        </>
      ) : (
        <TellForm
          readers={readers.data}
          text={text}
          hidden={hidden}
          busy={busy}
          error={error}
          onText={setText}
          onHidden={setHidden}
          onSend={send}
        />
      )}
      <LeaveGuard blocker={blocker} {...(codes ? t.leaveKey : t.leaveText)} />
    </OpenFrame>
  )
}
