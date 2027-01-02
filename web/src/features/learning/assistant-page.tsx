import { CaretDown } from '@phosphor-icons/react'
import { useEffect, useRef } from 'react'
import { useParams } from 'react-router'
import { interpolate } from '../../i18n/format.js'
import { displayName } from '../../session/session.js'
import { useSession } from '../../session/session-context.js'
import { pageTitle } from '../../shell/page-header.js'
import { Button } from '../../ui/button.js'
import { Composer } from '../../ui/composer.js'
import { HeadsetIcon, SealCheckIcon } from '../../ui/icons.js'
import { useReloadable } from '../time/use-reloadable.js'
import { loadMine } from './api.js'
import type { AssistantAnswer } from './assistant-api.js'
import { assistantMessages as t } from './assistant-messages.js'
import { MyTracksBack, SecuritySide, SecurityTabs } from './my-tracks-page.js'
import { type AssistantTurn, longestQuestion, useAssistant } from './use-assistant.js'
import './assistant.css'

function Answer({ answer }: { answer: AssistantAnswer }) {
  return (
    <>
      {answer.verdict ? (
        <span className={`as-verdict as-${answer.verdict}`}>{t.verdicts[answer.verdict]}</span>
      ) : null}
      <p className="as-bubble">{answer.reply}</p>
      {answer.reported ? (
        <span className="as-reported">
          <SealCheckIcon weight="fill" aria-hidden="true" />
          {t.reported}
        </span>
      ) : null}
      {answer.signals.length > 0 ? (
        <details className="as-signals">
          <summary>
            {t.signals}
            <CaretDown aria-hidden="true" />
          </summary>
          <ul>
            {answer.signals.map((signal) => (
              <li key={signal}>{signal}</li>
            ))}
          </ul>
        </details>
      ) : null}
    </>
  )
}

export function AssistantThread({
  name,
  turns,
  busy = false,
}: {
  name: string
  turns: readonly AssistantTurn[]
  busy?: boolean
}) {
  return (
    <ol className="as-thread" aria-label={t.thread} aria-live="polite">
      <li className="as-turn">
        <p className="as-bubble">{interpolate(t.hello, { name })}</p>
      </li>
      {turns.map((turn) => (
        <li key={turn.id} className={turn.from === 'you' ? 'as-turn as-you' : 'as-turn'}>
          <span className="e-visually-hidden">{turn.from === 'you' ? t.you : t.agent}: </span>
          {turn.from === 'you' ? <p className="as-bubble">{turn.text}</p> : <Answer answer={turn.answer} />}
        </li>
      ))}
      {busy ? (
        <li className="as-turn">
          <p className="as-bubble as-thinking">{t.thinking}</p>
        </li>
      ) : null}
    </ol>
  )
}

export function AssistantPage() {
  const { trackId = '' } = useParams()
  const { resource: mine, reload } = useReloadable(() => loadMine)
  const { turns, text, setText, busy, ask } = useAssistant((answer) => {
    if (answer.reported) reload()
  })
  const end = useRef<HTMLDivElement>(null)
  const name = displayName(useSession()).trim().split(/\s+/)[0] ?? ''
  useEffect(() => {
    document.title = pageTitle(t.title)
  }, [])
  const length = turns.length
  useEffect(() => {
    if (length > 0) end.current?.scrollIntoView({ block: 'end' })
  }, [length])

  const ready = mine.status === 'ready' ? mine.data : null
  return (
    <div className="e-body lr-body">
      <div className="lr-mine">
        <section className="lr-path-area as-area" aria-labelledby="as-title">
          <MyTracksBack />
          <SecurityTabs trackId={trackId} on="assistant" />
          <header className="as-head">
            <span className="as-mark">
              <HeadsetIcon aria-hidden="true" />
            </span>
            <div>
              <h1 id="as-title">{t.title}</h1>
              <p>{t.subtitle}</p>
            </div>
          </header>
          <AssistantThread name={name} turns={turns} busy={busy} />
          <div ref={end} className="as-end" />
          <div className="as-ask">
            <fieldset className="as-quick">
              <legend className="e-visually-hidden">{t.quickLabel}</legend>
              {t.quick.map((question) => (
                <Button key={question} size="sm" disabled={busy} onClick={() => ask(question)}>
                  {question}
                </Button>
              ))}
            </fieldset>
            <Composer
              value={text}
              onChange={setText}
              onSubmit={() => ask(text)}
              label={t.field}
              sendLabel={t.send}
              placeholder={t.placeholder}
              hint={t.hint}
              maxLength={longestQuestion}
              busy={busy}
            />
            <p className="as-privacy">{t.privacy}</p>
          </div>
        </section>
        <aside className="lr-side">
          <div className="lr-side-sticky">
            {ready?.security ? <SecuritySide days={ready.streakDays} numbers={ready.security} /> : null}
          </div>
        </aside>
      </div>
    </div>
  )
}
