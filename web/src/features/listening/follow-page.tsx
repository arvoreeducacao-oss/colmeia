import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { findCodes, MAX_MESSAGE_LENGTH, pageText, statusLabel } from '../../../../src/listening/public.js'
import { followRoute, shownAddress, tellRoute } from '../../app/no-trace.js'
import { formatCalendarDate } from '../../i18n/format.js'
import { haptic } from '../../phone/app-bridge.js'
import { usePhoneNotice } from '../../phone/frame.js'
import { useGoBack } from '../../phone/go-back.js'
import { GrowingField } from '../../phone/growing-field.js'
import { LineField } from '../../phone/line-field.js'
import { OpenFrame } from '../../phone/open-frame.js'
import { Button } from '../../ui/button.js'
import { Said } from './said.js'
import { addToReport, type Codes, type FollowedReport, openReport, TellError } from './tell-api.js'
import { LeaveGuard, useLeaveGuard } from './tell-guard.js'
import { tellMessages } from './tell-messages.js'
import { useForgetInBackground } from './tell-routes.js'
import { dayOf } from './view.js'
import './tell.css'

const t = tellMessages.follow

export function codesFrom(typed: string, field: keyof Codes, current: Codes): Codes {
  const { protocol, key } = findCodes(typed)
  if (protocol && key) return { protocol, key }
  return { ...current, [field]: typed.toUpperCase() }
}

export function CodesForm({
  codes,
  busy,
  error,
  onCodes,
  onOpen,
}: {
  codes: Codes
  busy: boolean
  error: string | null
  onCodes: (codes: Codes) => void
  onOpen: () => void
}) {
  return (
    <form
      className="phn-form rpt-form"
      onSubmit={(event) => {
        event.preventDefault()
        onOpen()
      }}
    >
      <LineField
        label={pageText.protocol}
        value={codes.protocol}
        autoCapitalize="characters"
        onChange={(typed) => onCodes(codesFrom(typed, 'protocol', codes))}
      />
      <LineField
        label={pageText.key}
        hint={t.keyHint}
        value={codes.key}
        autoCapitalize="characters"
        onChange={(typed) => onCodes(codesFrom(typed, 'key', codes))}
      />
      <div className="phn-send">
        {error ? (
          <p className="e-field-error" role="alert">
            {error}
          </p>
        ) : null}
        <Button
          type="submit"
          variant="primary"
          sends
          disabled={busy || !codes.protocol.trim() || !codes.key.trim()}
        >
          {pageText.open}
        </Button>
      </div>
    </form>
  )
}

export function Conversation({ report }: { report: FollowedReport }) {
  return (
    <>
      <p className="phn-form-lead">
        {pageText.received(formatCalendarDate(report.receivedOn, 'long'), statusLabel[report.status])}
      </p>
      <ol className="rpt-talk" aria-label={t.conversation}>
        <Said
          mine
          by={`${pageText.you}, ${formatCalendarDate(report.receivedOn)}`}
          piece={{ kind: 'text', text: report.content }}
        />
        {report.messages.map(({ author, text, at }) => (
          <Said
            key={at}
            mine={author === 'reporter'}
            by={`${author === 'reporter' ? pageText.you : pageText.them}, ${formatCalendarDate(dayOf(at))}`}
            piece={{ kind: 'text', text }}
          />
        ))}
      </ol>
    </>
  )
}

function AddMessage({
  codes,
  text,
  onText,
  onAdded,
}: {
  codes: Codes
  text: string
  onText: (text: string) => void
  onAdded: (report: FollowedReport) => void
}) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | undefined>()
  const notice = usePhoneNotice()
  const add = async () => {
    setBusy(true)
    setError(undefined)
    try {
      onAdded(await addToReport(codes, text.trim()))
      haptic('done')
      notice({ text: pageText.added, tone: 'ok' })
    } catch {
      haptic('wrong')
      setError(t.addFailed)
    } finally {
      setBusy(false)
    }
  }
  return (
    <form
      className="phn-form"
      onSubmit={(event) => {
        event.preventDefault()
        void add()
      }}
    >
      <GrowingField
        label={pageText.addLabel}
        value={text}
        max={MAX_MESSAGE_LENGTH}
        placeholder={t.placeholder}
        error={error}
        onChange={onText}
      />
      <div className="phn-send">
        <Button type="submit" variant="primary" sends disabled={busy || text.trim() === ''}>
          {pageText.add}
        </Button>
      </div>
    </form>
  )
}

function AskAgain() {
  const goBack = useGoBack(followRoute, shownAddress)
  const asked = useRef(false)
  useEffect(() => {
    if (asked.current) return
    asked.current = true
    goBack()
  }, [goBack])
  return null
}

const noCodes: Codes = { protocol: '', key: '' }

export function FollowPage() {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const [codes, setCodes] = useState<Codes>(noCodes)
  const [report, setReport] = useState<FollowedReport | null>(null)
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const opened = params.has('open')
  const goBack = useGoBack(opened ? followRoute : tellRoute, shownAddress)
  const { blocker } = useLeaveGuard(opened && text.trim() !== '')

  const open = async () => {
    setBusy(true)
    setError(null)
    try {
      setReport(await openReport({ protocol: codes.protocol.trim(), key: codes.key.trim() }))
      setText('')
      navigate(`${followRoute}?open`, { mask: shownAddress })
    } catch (caught) {
      haptic('wrong')
      setError(caught instanceof TellError && caught.code === 'not_found' ? pageText.notFound : t.openFailed)
    } finally {
      setBusy(false)
    }
  }

  const forget = useCallback(() => {
    setReport(null)
    setCodes(noCodes)
    setText('')
  }, [])
  useEffect(() => {
    if (!opened) forget()
  }, [forget, opened])
  useForgetInBackground(opened && report !== null && text.trim() === '', forget)

  if (opened && !report) return <AskAgain />
  return (
    <OpenFrame title={opened && report ? report.protocol : pageText.followTitle} onBack={goBack}>
      {opened && report ? (
        <>
          <Conversation report={report} />
          <AddMessage
            codes={{ protocol: codes.protocol.trim(), key: codes.key.trim() }}
            text={text}
            onText={setText}
            onAdded={(fresh) => {
              setReport(fresh)
              setText('')
            }}
          />
        </>
      ) : (
        <CodesForm
          codes={codes}
          busy={busy}
          error={error}
          onCodes={(next) => {
            setCodes(next)
            setError(null)
          }}
          onOpen={open}
        />
      )}
      <LeaveGuard blocker={blocker} {...tellMessages.leaveText} />
    </OpenFrame>
  )
}
