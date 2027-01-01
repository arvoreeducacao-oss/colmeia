import { CaretRight } from '@phosphor-icons/react'
import { type ReactNode, useEffect, useRef, useState } from 'react'
import { Navigate } from 'react-router'
import { interpolate, plural } from '../../i18n/format.js'
import { haptic } from '../../phone/app-bridge.js'
import { useBarTitle } from '../../phone/bar-title.js'
import { ByAi } from '../../phone/by-ai.js'
import { MessageField } from '../../phone/message-field.js'
import { PhoneGroup } from '../../phone/rows.js'
import { PageHeader } from '../../shell/page-header.js'
import { AiMark } from '../../ui/ai.js'
import { Bone } from '../../ui/bone.js'
import { Button, ButtonLink } from '../../ui/button.js'
import { HoldNote, useHold } from '../../ui/hold.js'
import { LeaveGuard, useLeaveGuard } from '../listening/tell-guard.js'
import {
  type IntakeQuestion,
  type OpeningDraft,
  openingRequestMaxLength,
  openingRequestMinLength,
  type RequestedOpening,
} from './api/schemas.js'
import { messages } from './messages.js'
import {
  answeredFor,
  answerOf,
  extraQuestions,
  leaderFromRequest,
  outlineFields,
  outlineLabel,
  outlineValue,
  questionFor,
} from './opening-request-model.js'
import { openingsRoute } from './phone-openings.js'
import { useOpeningRequest } from './use-opening-request.js'

const text = messages.openingRequest
const t = text.phone
const d = text.draft
const longestAnswer = 1000

export type Turn = { key: string; from: 'ai' | 'you'; text: string }

export function turnsOf({
  asked,
  opening,
  resumed,
  current,
  approves,
  ready,
}: {
  asked: string | null
  opening: RequestedOpening | null
  resumed: boolean
  current: IntakeQuestion | null
  approves: boolean
  ready: boolean
}): Turn[] {
  const turns: Turn[] = []
  if (resumed && opening)
    turns.push({ key: 'resumed', from: 'ai', text: interpolate(t.resumed, { title: opening.title }) })
  else turns.push({ key: 'hello', from: 'ai', text: t.hello })
  if (asked) turns.push({ key: 'asked', from: 'you', text: asked })
  if (!opening) return turns
  if (!resumed) turns.push({ key: 'read', from: 'ai', text: plural(opening.questions.length, t.read) })
  for (const question of opening.questions) {
    const answer = answerOf(opening, question.id)
    if (!answer && question.id !== current?.id) continue
    turns.push({ key: `q:${question.id}`, from: 'ai', text: question.question })
    if (answer) turns.push({ key: `a:${question.id}`, from: 'you', text: answer })
  }
  if (ready) turns.push({ key: 'ready', from: 'ai', text: approves ? t.readyToCheck : t.ready })
  return turns
}

function Thread({ turns, working }: { turns: readonly Turn[]; working: string | null }) {
  return (
    <ol className="phn-thread opn-thread" aria-label={t.thread} aria-live="polite">
      {turns.map((turn) => (
        <li
          key={turn.key}
          id={turn.key === 'ready' ? 'opn-ready' : undefined}
          className={`phn-said${turn.from === 'you' ? ' is-mine' : ''}${turn.key === 'ready' ? ' opn-ready' : ''}`}
        >
          <span className="e-visually-hidden">{turn.from === 'you' ? t.you : t.ai}: </span>
          <p className="phn-bubble">{turn.text}</p>
        </li>
      ))}
      {working ? (
        <li className="phn-said">
          <span className="phn-ai">
            <AiMark state="working" />
            {working}
          </span>
        </li>
      ) : null}
    </ol>
  )
}

function Choices({
  question,
  busy,
  onAnswer,
}: {
  question: IntakeQuestion
  busy: boolean
  onAnswer: (answer: string) => void
}) {
  const off = useHold() !== null || busy
  const suggested = question.suggestion?.option ?? null
  return (
    <>
      <ul className="opn-choices">
        {question.options.map((option, position) => (
          <li key={option}>
            <button type="button" className="opn-choice" disabled={off} onClick={() => onAnswer(option)}>
              <span>
                {option}
                {position === suggested && question.suggestion ? (
                  <small>{question.suggestion.reason}</small>
                ) : null}
              </span>
              {position === suggested ? <ByAi>{text.question.suggested}</ByAi> : null}
            </button>
          </li>
        ))}
      </ul>
      <div className="opn-skip">
        <Button
          variant="tertiary"
          className="phn-link"
          sends
          disabled={busy}
          onClick={() => onAnswer(text.question.skipAnswer)}
        >
          {text.question.skip}
        </Button>
      </div>
    </>
  )
}

function Fact({ label, source, children }: { label: string; source?: string | null; children: ReactNode }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd>
        {children}
        {source ? <small>{source}</small> : null}
      </dd>
    </div>
  )
}

const capital = (value: string) => value.charAt(0).toLocaleUpperCase('pt-BR') + value.slice(1)

export function DraftSoFar({
  opening,
  pieces,
  asking,
  done,
}: {
  opening: RequestedOpening | null
  pieces: Partial<OpeningDraft>
  asking: string | null
  done: boolean
}) {
  const draft: Partial<OpeningDraft> = opening?.draft ?? pieces
  const title = draft.title ?? opening?.title ?? null
  const team = draft.teamName !== undefined ? draft.teamName : (opening?.teamName ?? null)
  const known = opening !== null || draft.title !== undefined
  const bone = <Bone width="62%" height={13} />
  const answered = (question: IntakeQuestion, label: string) => {
    const answer = opening ? answerOf(opening, question.id) : null
    return (
      <Fact key={question.id} label={label} source={answer ? capital(d.yours) : null}>
        {answer ?? <span className={asking === question.id ? 'is-asked' : 'is-missing'}>{d.missing}</span>}
      </Fact>
    )
  }
  return (
    <PhoneGroup id="opn-so-far" title={done ? t.done : t.soFar}>
      <dl className="phn-facts opn-draft">
        <Fact
          label={d.role}
          source={
            opening
              ? [
                  capital(plural(opening.headcount, d.headcount)),
                  opening.hiringManager ? interpolate(d.leader, { name: opening.hiringManager.name }) : null,
                  leaderFromRequest(opening) ? d.fromRequest : null,
                ]
                  .filter(Boolean)
                  .join(', ')
              : null
          }
        >
          {title ?? bone}
        </Fact>
        <Fact label={d.team}>{team ?? (known ? <span className="is-missing">{d.missing}</span> : bone)}</Fact>
        {outlineFields.map((field) => {
          const label = outlineLabel[field]
          const value = outlineValue(draft, field)
          if (value !== null)
            return (
              <Fact
                key={field}
                label={label}
                source={capital(opening && answeredFor(opening, label) ? d.yours : d.suggested)}
              >
                {value}
              </Fact>
            )
          const question = opening ? questionFor(opening, label) : null
          return question ? answered(question, label) : null
        })}
        {opening
          ? extraQuestions(opening, pieces).map((question) =>
              answered(question, question.field ?? question.question),
            )
          : null}
        {opening && opening.stages.length > 0 ? (
          <Fact label={d.stages} source={capital(d.fromProcess)}>
            {opening.stages
              .map(({ name, owner }) => (owner === 'agent' ? interpolate(t.aiStage, { name }) : name))
              .join(', ')}
          </Fact>
        ) : null}
        <Fact label={t.approver}>{t.approvers}</Fact>
      </dl>
      {draft.summary ? (
        <div className="opn-about e-copyable">
          <ByAi>{d.about}</ByAi>
          <p>{draft.summary}</p>
        </div>
      ) : null}
    </PhoneGroup>
  )
}

export function AskExamples({ onPick }: { onPick: (example: string) => void }) {
  return (
    <PhoneGroup id="opn-examples" title={text.examples.label}>
      <ul className="phn-rows">
        {text.examples.items.map((item) => (
          <li key={item}>
            <button
              type="button"
              className="phn-row"
              onClick={() => {
                haptic('tap')
                onPick(item)
              }}
            >
              <span className="phn-row-text is-whole">
                <span className="phn-row-title">{item}</span>
              </span>
              <CaretRight className="phn-row-go" weight="bold" aria-hidden="true" />
            </button>
          </li>
        ))}
      </ul>
    </PhoneGroup>
  )
}

export function PhoneAskOpeningPage() {
  const request = useOpeningRequest(openingsRoute)
  const { phase, opening, current, value, sent, approves, resumed, work, failure, elsewhere } = request
  const [own, setOwn] = useState('')
  const end = useRef<HTMLDivElement>(null)
  const guard = useLeaveGuard(!sent && value.trim().length >= openingRequestMinLength)
  const ready = phase === 'ready'
  const working = work && work.startedAt !== null ? work.label : null
  useBarTitle(t.title)
  const { aboutShown } = request
  useEffect(() => {
    if (phase === 'revealing') aboutShown()
  }, [phase, aboutShown])
  useEffect(() => {
    if (!ready) return
    haptic('done')
    document.getElementById('opn-ready')?.scrollIntoView({ block: 'start' })
  }, [ready])
  const turns = turnsOf({
    asked: sent && !resumed ? value.trim() : null,
    opening,
    resumed,
    current,
    approves,
    ready,
  })
  const step = ready ? null : `${turns.length}:${working ?? ''}`
  useEffect(() => {
    if (sent && step) end.current?.scrollIntoView({ block: 'end' })
  }, [sent, step])
  if (elsewhere !== null)
    return <Navigate to={`/openings/new?opening=${encodeURIComponent(elsewhere)}`} replace />
  const reply = (answer: string) => {
    if (!current || phase !== 'asking') return
    haptic('tap')
    setOwn('')
    request.answer(current, answer)
  }
  return (
    <div className="phn-page">
      <PageHeader title={text.title} />
      <Thread turns={turns} working={working} />
      {current ? <Choices question={current} busy={phase === 'answering'} onAnswer={reply} /> : null}
      <div ref={end} className="phn-thread-end" />
      {!sent && value.trim() === '' ? <AskExamples onPick={request.setValue} /> : null}
      {sent ? (
        <DraftSoFar opening={opening} pieces={request.pieces} asking={current?.id ?? null} done={ready} />
      ) : null}
      <div className="phn-send opn-foot">
        {ready && opening ? (
          <>
            <ButtonLink to={`${openingsRoute}/${opening.id}`} variant="primary">
              {approves ? text.ready.yourSee : text.ready.see}
            </ButtonLink>
            <Button onClick={request.reset}>{text.ready.another}</Button>
          </>
        ) : (
          <>
            <HoldNote />
            {failure ? (
              <p className="e-field-error" role="alert">
                {text.failed[failure]}
              </p>
            ) : null}
            {sent ? (
              <MessageField
                label={text.question.otherLabel}
                placeholder={current ? t.other : t.waiting}
                sendLabel={text.question.otherSend}
                value={own}
                maxLength={longestAnswer}
                busy={phase !== 'asking'}
                onChange={setOwn}
                onSend={() => reply(own.trim())}
              />
            ) : (
              <MessageField
                label={text.label}
                placeholder={t.placeholder}
                sendLabel={text.send}
                value={value}
                minLength={openingRequestMinLength}
                maxLength={openingRequestMaxLength}
                busy={false}
                onChange={request.setValue}
                onSend={() => {
                  haptic('tap')
                  request.send()
                }}
              />
            )}
          </>
        )}
      </div>
      <LeaveGuard
        blocker={guard.blocker}
        title={t.leave.title}
        text={t.leave.text}
        confirm={t.leave.confirm}
        stay={t.leave.stay}
      />
    </div>
  )
}
