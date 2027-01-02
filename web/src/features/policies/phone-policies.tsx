import { ArrowUp } from '@phosphor-icons/react'
import { useEffect, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { sectionsOf } from '../../../../src/policies/model.js'
import { useResource } from '../../api/use-resource.js'
import { formatCalendarDate, interpolate } from '../../i18n/format.js'
import { haptic } from '../../phone/app-bridge.js'
import { PhoneEmpty } from '../../phone/empty.js'
import { PhoneLoading } from '../../phone/loading.js'
import { PhoneGroup, PhoneRow } from '../../phone/rows.js'
import { PhoneTrouble } from '../../phone/trouble.js'
import { PageHeader } from '../../shell/page-header.js'
import { AiMark, AiTag } from '../../ui/ai.js'
import { useAutoGrow } from '../../ui/auto-grow.js'
import { Bone } from '../../ui/bone.js'
import { Button, ButtonLink } from '../../ui/button.js'
import { ScrollIcon } from '../../ui/icons.js'
import { Textarea } from '../../ui/input.js'
import { localDate } from '../admission/view.js'
import { type Answer, askPolicies, type Citation, loadReadable, type ReadablePolicy } from './api.js'
import { policiesMessages } from './messages.js'
import { showSection } from './mine-page.js'
import { anchorOf, sectionPath } from './view.js'

const t = policiesMessages.mine
const route = '/me/policies'

export const policyParams = ['policy', 'asked'] as const

const policyPath = (id: string) => `${route}?policy=${encodeURIComponent(id)}`

export type Exchange = { id: number; question: string; reply: Answer | 'waiting' | 'failed' }

export function useExchanges(ask: (question: string) => Promise<Answer> = askPolicies) {
  const [exchanges, setExchanges] = useState<readonly Exchange[]>([])
  const reply = (id: number, question: string) => {
    const settle = (answer: Exchange['reply']) =>
      setExchanges((current) => current.map((item) => (item.id === id ? { ...item, reply: answer } : item)))
    settle('waiting')
    ask(question).then(
      (answer) => {
        haptic('done')
        settle(answer)
      },
      () => {
        haptic('wrong')
        settle('failed')
      },
    )
  }
  return {
    exchanges,
    retry: ({ id, question }: Exchange) => reply(id, question),
    send: (question: string) => {
      const id = exchanges.length
      setExchanges((current) => [...current, { id, question, reply: 'waiting' }])
      reply(id, question)
    },
  }
}

export function Composer({
  placeholder,
  busy = false,
  onSend,
}: {
  placeholder: string
  busy?: boolean
  onSend: (question: string) => void
}) {
  const [question, setQuestion] = useState('')
  const [short, setShort] = useState(false)
  const ref = useAutoGrow(question)
  const submit = () => {
    if (busy) return
    const text = question.trim()
    if (text.length < 3) {
      haptic('wrong')
      setShort(true)
      ref.current?.focus()
      return
    }
    haptic('tap')
    setQuestion('')
    onSend(text)
  }
  return (
    <form
      className="po-composer"
      onSubmit={(event) => {
        event.preventDefault()
        submit()
      }}
    >
      {short ? (
        <p id="po-short" className="e-field-error" role="alert">
          {t.tooShort}
        </p>
      ) : null}
      <div className="po-pill">
        <Textarea
          ref={ref}
          rows={1}
          maxLength={1000}
          enterKeyHint="send"
          aria-label={t.askLabel}
          aria-invalid={short ? true : undefined}
          aria-describedby={short ? 'po-short' : undefined}
          placeholder={placeholder}
          value={question}
          onChange={(event) => {
            setQuestion(event.target.value)
            setShort(false)
          }}
          onKeyDown={(event) => {
            if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing) return
            event.preventDefault()
            submit()
          }}
        />
        <Button type="submit" variant="primary" sends disabled={busy} aria-label={t.ask}>
          <ArrowUp weight="bold" aria-hidden="true" />
        </Button>
      </div>
    </form>
  )
}

export function PolicyList({
  policies,
  onSend,
}: {
  policies: readonly ReadablePolicy[]
  onSend: (question: string) => void
}) {
  return (
    <>
      <div className="po-start">
        <Composer placeholder={t.askPlaceholder} onSend={onSend} />
        <p className="phn-form-note">{t.help}</p>
      </div>
      <PhoneGroup id="po-readable" title={t.list} count={policies.length}>
        <ul className="phn-rows">
          {policies.map(({ id, title, publishedAt, audience }) => {
            const updated = interpolate(t.phone.rowUpdated, {
              date: formatCalendarDate(localDate(publishedAt)),
            })
            return (
              <li key={id}>
                <PhoneRow
                  title={title}
                  detail={audience === 'leaders' ? `${updated}, ${t.leaders.toLowerCase()}` : updated}
                  whole
                  to={policyPath(id)}
                />
              </li>
            )
          })}
        </ul>
      </PhoneGroup>
    </>
  )
}

function Sources({ id, citations }: { id: number; citations: readonly Citation[] }) {
  if (citations.length === 0) return null
  return (
    <PhoneGroup id={`po-sources-${id}`} title={t.phone.sources}>
      <ul className="phn-rows">
        {citations.map(({ policyId, title, section }) => (
          <li key={`${policyId}:${section}`}>
            <PhoneRow title={title} detail={section} whole to={sectionPath(policyId, section)} />
          </li>
        ))}
      </ul>
    </PhoneGroup>
  )
}

function Reply({ exchange, onRetry }: { exchange: Exchange; onRetry: () => void }) {
  const { reply } = exchange
  if (reply === 'waiting')
    return (
      <p className="po-wait">
        <AiMark state="working" />
        {t.asking}
      </p>
    )
  if (reply === 'failed')
    return (
      <div className="po-failed">
        <p className="e-field-error">{t.failure}</p>
        <Button sends onClick={onRetry}>
          {t.phone.retry}
        </Button>
      </div>
    )
  const text = reply.status === 'no_policies' ? t.noPolicies : reply.text
  return (
    <>
      <div className="po-reply">
        <p className="po-answer-head">
          <AiMark />
          <AiTag>{reply.status === 'answered' ? t.answerTag : t.unknownTag}</AiTag>
        </p>
        <p className="e-copyable">{text}</p>
      </div>
      {reply.status === 'answered' ? <Sources id={exchange.id} citations={reply.citations} /> : null}
    </>
  )
}

export function PolicyThread({
  exchanges,
  onSend,
  onRetry,
}: {
  exchanges: readonly Exchange[]
  onSend: (question: string) => void
  onRetry: (exchange: Exchange) => void
}) {
  const last = useRef<HTMLElement>(null)
  const count = exchanges.length
  useEffect(() => {
    if (count > 1) last.current?.scrollIntoView({ block: 'start' })
  }, [count])
  return (
    <div className="phn-page">
      <div aria-live="polite">
        {exchanges.map((exchange, index) => (
          <section
            key={exchange.id}
            ref={index === count - 1 ? last : undefined}
            className="po-exchange"
            aria-label={exchange.question}
          >
            <p className="po-question">{exchange.question}</p>
            <Reply exchange={exchange} onRetry={() => onRetry(exchange)} />
          </section>
        ))}
      </div>
      <div className="phn-send po-again">
        <Composer
          placeholder={t.phone.again}
          busy={exchanges.some(({ reply }) => reply === 'waiting')}
          onSend={onSend}
        />
      </div>
    </div>
  )
}

export function PolicyReading({ policy, section }: { policy: ReadablePolicy; section: string | null }) {
  useEffect(() => {
    if (section) showSection(anchorOf(policy.id, section))
  }, [policy.id, section])
  const titled = /^\s*#/.test(policy.body)
  return (
    <article className="po-reading e-copyable">
      <p className="po-updated">
        {interpolate(t.phone.updated, {
          version: policy.version,
          date: formatCalendarDate(localDate(policy.publishedAt), 'long'),
        })}
        {policy.audience === 'leaders' ? ` · ${t.leaders}` : ''}
      </p>
      {sectionsOf(policy.body).map(({ heading, text }, index) => (
        <section key={heading} id={anchorOf(policy.id, heading)}>
          {index === 0 && !titled ? null : <h2>{heading}</h2>}
          {text.split(/\n{2,}/).map((paragraph) => (
            <p key={paragraph}>{paragraph}</p>
          ))}
        </section>
      ))}
    </article>
  )
}

function ListBones() {
  return (
    <div className="phn-bones" aria-hidden="true">
      <div className="po-start">
        <Bone className="po-bone-pill" />
        <Bone width="92%" height={11} />
      </div>
      <div className="phn-group-title">
        <Bone width="188px" height={16} />
      </div>
      {['44%', '52%', '48%', '56%'].map((width) => (
        <div key={width} className="phn-row">
          <span className="phn-row-text">
            <Bone width={width} height={15} />
            <Bone width="38%" height={11} />
          </span>
        </div>
      ))}
    </div>
  )
}

export function PhonePoliciesPage() {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const resource = useResource(loadReadable)
  const { exchanges, send, retry } = useExchanges()
  const chosen = params.get('policy')
  const policies = resource.status === 'ready' ? resource.data : []
  const policy = policies.find(({ id }) => id === chosen)
  const asked = params.has('asked') && exchanges.length > 0
  return (
    <>
      <PageHeader title={policy?.title ?? t.title} />
      {resource.status === 'loading' ? (
        <PhoneLoading label={t.loading}>
          <ListBones />
        </PhoneLoading>
      ) : resource.status === 'error' ? (
        <PhoneTrouble {...policiesMessages.board.failure} onRetry={() => resource.retry?.()} />
      ) : policy ? (
        <PolicyReading policy={policy} section={params.get('section')} />
      ) : chosen ? (
        <PhoneEmpty
          icon={ScrollIcon}
          title={t.phone.missing.title}
          text={t.phone.missing.text}
          action={
            <ButtonLink to={route} replace>
              {t.phone.missing.action}
            </ButtonLink>
          }
        />
      ) : policies.length === 0 ? (
        <PhoneEmpty icon={ScrollIcon} title={t.noPolicies} text={t.phone.noPoliciesText} />
      ) : asked ? (
        <PolicyThread exchanges={exchanges} onSend={send} onRetry={retry} />
      ) : (
        <PolicyList
          policies={policies}
          onSend={(question) => {
            send(question)
            navigate(`${route}?asked=1`)
          }}
        />
      )}
    </>
  )
}
