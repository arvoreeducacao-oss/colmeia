import { CaretRight } from '@phosphor-icons/react'
import { useEffect, useRef } from 'react'
import { useParams } from 'react-router'
import { interpolate } from '../../i18n/format.js'
import { haptic } from '../../phone/app-bridge.js'
import { MessageField } from '../../phone/message-field.js'
import { displayName } from '../../session/session.js'
import { useSession } from '../../session/session-context.js'
import { pageTitle } from '../../shell/page-header.js'
import { Bone } from '../../ui/bone.js'
import { HeadsetIcon, SealCheckIcon } from '../../ui/icons.js'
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
      <p className="phn-bubble">{answer.reply}</p>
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
          <SealCheckIcon weight="fill" aria-hidden="true" />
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
    <ol className="phn-thread" aria-label={t.thread} aria-live="polite">
      <li className="phn-said">
        <p className="phn-bubble">{interpolate(t.hello, { name })}</p>
      </li>
      {turns.map((turn) => (
        <li key={turn.id} className={turn.from === 'you' ? 'phn-said is-mine' : 'phn-said'}>
          <span className="e-visually-hidden">{turn.from === 'you' ? t.you : t.agent}: </span>
          {turn.from === 'you' ? <p className="phn-bubble">{turn.text}</p> : <Answer answer={turn.answer} />}
        </li>
      ))}
      {busy ? (
        <li className="phn-said">
          <span className="e-visually-hidden">{t.thinking}</span>
          <span className="phn-bubble phn-thinking phn-bones" aria-hidden="true">
            <Bone width="188px" height={12} />
            <Bone width="120px" height={12} />
          </span>
        </li>
      ) : null}
    </ol>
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
          <HeadsetIcon weight="bold" />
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
      <div ref={end} className="phn-thread-end" />
      <div className="tk-foot tk-asking">
        <MessageField
          label={t.field}
          placeholder={t.placeholder}
          sendLabel={t.send}
          value={text}
          maxLength={longestQuestion}
          busy={busy}
          onChange={setText}
          onSend={() => ask(text)}
        />
      </div>
    </div>
  )
}
