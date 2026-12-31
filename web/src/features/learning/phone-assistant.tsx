import { ArrowUp, CaretRight, Headset, SealCheck } from '@phosphor-icons/react'
import { type FormEvent, useEffect, useLayoutEffect, useRef } from 'react'
import { useParams } from 'react-router'
import { interpolate } from '../../i18n/format.js'
import { haptic } from '../../phone/app-bridge.js'
import { displayName } from '../../session/session.js'
import { useSession } from '../../session/session-context.js'
import { pageTitle } from '../../shell/page-header.js'
import { Bone } from '../../ui/bone.js'
import { Textarea } from '../../ui/input.js'
import { StatusDot } from '../../ui/status-dot.js'
import { useReloadable } from '../time/use-reloadable.js'
import { loadMine } from './api.js'
import type { AssistantAnswer } from './assistant-api.js'
import { assistantMessages } from './assistant-messages.js'
import { SecurityTabs } from './phone-track.js'
import { type AssistantTurn, longestQuestion, useAssistant } from './use-assistant.js'
import './phone-tracks.css'

const t = assistantMessages
const verdictDots = { likely_scam: 'risk', suspicious: 'warn', safe: 'ok' } as const

function Answer({ answer }: { answer: AssistantAnswer }) {
  return (
    <>
      {answer.verdict ? (
        <span className="tk-said-by">
          <StatusDot status={verdictDots[answer.verdict]} />
          {t.verdicts[answer.verdict]}
        </span>
      ) : null}
      <p className="tk-bubble">{answer.reply}</p>
      {answer.signals.length > 0 ? (
        <details className="tk-signals">
          <summary>
            {t.signals}
            <CaretRight weight="bold" aria-hidden="true" />
          </summary>
          <ul>
            {answer.signals.map((signal) => (
              <li key={signal}>{signal}</li>
            ))}
          </ul>
        </details>
      ) : null}
      {answer.reported ? (
        <span className="tk-reported">
          <SealCheck weight="fill" aria-hidden="true" />
          {t.reported}
        </span>
      ) : null}
    </>
  )
}

export function PhoneAssistantThread({
  name,
  turns,
  busy = false,
}: {
  name: string
  turns: readonly AssistantTurn[]
  busy?: boolean
}) {
  return (
    <ol className="tk-thread" aria-label={t.thread} aria-live="polite">
      <li className="tk-said">
        <p className="tk-bubble">{interpolate(t.hello, { name })}</p>
      </li>
      {turns.map((turn) => (
        <li key={turn.id} className={turn.from === 'you' ? 'tk-said is-mine' : 'tk-said'}>
          <span className="e-visually-hidden">{turn.from === 'you' ? t.you : t.agent}: </span>
          {turn.from === 'you' ? <p className="tk-bubble">{turn.text}</p> : <Answer answer={turn.answer} />}
        </li>
      ))}
      {busy ? (
        <li className="tk-said">
          <span className="e-visually-hidden">{t.thinking}</span>
          <span className="tk-bubble tk-thinking phn-bones" aria-hidden="true">
            <Bone width="188px" height={12} />
            <Bone width="120px" height={12} />
          </span>
        </li>
      ) : null}
    </ol>
  )
}

function Field({
  text,
  busy,
  onChange,
  onSend,
}: {
  text: string
  busy: boolean
  onChange: (text: string) => void
  onSend: () => void
}) {
  const field = useRef<HTMLTextAreaElement>(null)
  useLayoutEffect(() => {
    const element = field.current
    if (!element) return
    element.style.height = 'auto'
    if (text) element.style.height = `${element.scrollHeight}px`
  }, [text])
  const submit = (event: FormEvent) => {
    event.preventDefault()
    onSend()
  }
  return (
    <form className="tk-foot tk-asking" onSubmit={submit}>
      <div className="tk-ask">
        <Textarea
          ref={field}
          rows={1}
          aria-label={t.field}
          placeholder={t.placeholder}
          maxLength={longestQuestion}
          value={text}
          onChange={(event) => onChange(event.target.value)}
        />
        <button type="submit" aria-label={t.send} disabled={busy || text.trim() === ''}>
          <ArrowUp weight="bold" aria-hidden="true" />
        </button>
      </div>
    </form>
  )
}

export function PhoneAssistantPage() {
  const { trackId = '' } = useParams()
  const { resource } = useReloadable(() => loadMine)
  const { turns, text, setText, busy, ask } = useAssistant(() => haptic('tap'))
  const end = useRef<HTMLDivElement>(null)
  const name = displayName(useSession()).trim().split(/\s+/)[0] ?? ''
  const track =
    resource.status === 'ready' ? resource.data.tracks.find((item) => item.id === trackId) : undefined
  const title = track?.title ?? (resource.status === 'loading' ? null : t.title)
  useEffect(() => {
    if (title) document.title = pageTitle(title)
  }, [title])
  const length = turns.length
  useEffect(() => {
    if (length > 0) end.current?.scrollIntoView({ block: 'end' })
  }, [length])

  return (
    <div className="tk-lesson tk-assistant">
      <SecurityTabs trackId={trackId} on="assistant" />
      <header className="tk-agent">
        <span aria-hidden="true">
          <Headset weight="bold" />
        </span>
        <div>
          <h2>{t.title}</h2>
          <p>{t.subtitle}</p>
        </div>
      </header>
      <PhoneAssistantThread name={name} turns={turns} busy={busy} />
      {length === 0 ? (
        <section aria-labelledby="tk-quick">
          <h3 className="phn-group-title" id="tk-quick">
            {t.quickLabel}
          </h3>
          <ul className="phn-rows">
            {t.quick.map((question) => (
              <li key={question}>
                <button
                  type="button"
                  className="phn-row tk-press"
                  onClick={() => {
                    haptic('tap')
                    ask(question)
                  }}
                >
                  <span className="phn-row-text">
                    <span className="phn-row-title tk-wrap">{question}</span>
                  </span>
                  <CaretRight className="phn-row-go" weight="bold" aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      <p className="tk-privacy">{t.privacy}</p>
      <div ref={end} className="tk-thread-end" />
      <Field text={text} busy={busy} onChange={setText} onSend={() => ask(text)} />
    </div>
  )
}
