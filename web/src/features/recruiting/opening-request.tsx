import './opening-request.css'
import { CaretRight, Check } from '@phosphor-icons/react'
import { type FormEvent, type ReactNode, useEffect, useId, useRef, useState } from 'react'
import { Link, Navigate } from 'react-router'
import { interpolate } from '../../i18n/format.js'
import { pageTitle } from '../../shell/page-header.js'
import { AiMark, AiTag, AiWork, StreamText } from '../../ui/ai.js'
import { TeamIcon } from '../../ui/bar-icons.js'
import { Button, ButtonLink } from '../../ui/button.js'
import { Composer } from '../../ui/composer.js'
import { CheckCircleIcon, PencilSimpleIcon } from '../../ui/icons.js'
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
  subtitleOf,
} from './opening-request-model.js'
import { useOpeningRequest } from './use-opening-request.js'

const text = messages.openingRequest

export function Examples({ onPick }: { onPick: (example: string) => void }) {
  return (
    <div className="orq-examples">
      <p className="orq-examples-label">{text.examples.label}</p>
      <ul className="orq-examples-list">
        {text.examples.items.map((item) => (
          <li key={item}>
            <button type="button" className="orq-example" onClick={() => onPick(item)}>
              {item}
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}

function Missing({ asking }: { asking: boolean }) {
  return <span className={`orq-missing${asking ? ' is-asking' : ''}`}>{text.draft.missing}</span>
}

function Row({
  label,
  source,
  className,
  children,
}: {
  label: string
  source?: string | null
  className?: string
  children: ReactNode
}) {
  return (
    <div className={`orq-row${className ? ` ${className}` : ''}`}>
      <dt className="orq-key">
        {label}
        {source ? <span className="orq-source">{source}</span> : null}
      </dt>
      <dd className="orq-value">{children}</dd>
    </div>
  )
}

export function DraftOutline() {
  const labels = [text.draft.role, text.draft.team, text.draft.workplace, text.draft.pay, text.draft.stages]
  return (
    <section className="orq-draft orq-outline" aria-label={text.draft.label}>
      <p className="orq-outline-lead">
        <AiMark state="idle" />
        {text.empty}
      </p>
      <dl className="orq-rows">
        {labels.map((label) => (
          <Row key={label} label={label}>
            <i className="orq-dash" />
          </Row>
        ))}
      </dl>
    </section>
  )
}

export function DraftCard({
  opening,
  asking,
  preview,
  flashed,
  pieces = {},
  sent,
  approves = false,
  onAboutDone,
}: {
  opening: RequestedOpening | null
  asking: string | null
  preview: { questionId: string; value: string } | null
  flashed: string | null
  sent: boolean
  approves?: boolean
  onAboutDone?: () => void
}) {
  const draft: Partial<OpeningDraft> = opening?.draft ?? pieces
  const title = draft.title ?? opening?.title ?? null
  const teamName = draft.teamName !== undefined ? draft.teamName : (opening?.teamName ?? null)
  const known = opening !== null || draft.title !== undefined
  const sourceOf = (label: string) =>
    opening && answeredFor(opening, label) ? text.draft.yours : text.draft.suggested
  const questionRow = (question: IntakeQuestion, label: string) => {
    if (!opening) return null
    const answer = answerOf(opening, question.id)
    const showing = preview?.questionId === question.id ? preview.value : null
    const classes = [asking === question.id ? 'is-asking' : '', flashed === question.id ? 'e-flash' : '']
      .filter(Boolean)
      .join(' ')
    return (
      <Row
        key={question.id}
        label={label}
        source={answer ? text.draft.yours : null}
        className={classes || undefined}
      >
        {answer ? (
          <span className="e-enter">{answer}</span>
        ) : showing ? (
          <span className="orq-preview">{showing}</span>
        ) : (
          <Missing asking={asking === question.id} />
        )}
      </Row>
    )
  }
  const outlineRows = outlineFields.map((field) => {
    const label = outlineLabel[field]
    const value = outlineValue(draft, field)
    if (value !== null) {
      return (
        <Row key={field} label={label} source={sourceOf(label)}>
          <span key={value} className="e-enter">
            {value}
          </span>
        </Row>
      )
    }
    const question = opening ? questionFor(opening, label) : null
    if (question) return questionRow(question, label)
    return (
      <Row key={field} label={label}>
        <i className="orq-dash" />
      </Row>
    )
  })
  const complete = Boolean(opening?.draft)
  return (
    <article
      className={`orq-draft e-ai-draft${sent ? ' is-owned' : ''}`}
      aria-label={text.draft.label}
      aria-busy={opening ? undefined : true}
    >
      <header className="orq-draft-head e-ai-wash">
        <p className="orq-draft-tag">
          {sent ? <CheckCircleIcon aria-hidden="true" /> : <AiMark state={complete ? 'asking' : 'working'} />}
          {sent
            ? approves
              ? text.draft.waitingYou
              : text.draft.sent
            : complete
              ? text.draft.complete
              : text.draft.label}
        </p>
        <h2 className="orq-draft-title">
          {title ? (
            <span key={title} className="e-enter">
              {title}
            </span>
          ) : (
            <i className="sk-bone orq-bone-title" />
          )}
        </h2>
        <p className="orq-draft-sub">
          {opening ? (
            <span className="e-enter">
              {subtitleOf(opening)}
              {leaderFromRequest(opening) ? (
                <span className="orq-draft-origin"> · {text.draft.fromRequest}</span>
              ) : null}
            </span>
          ) : (
            <i className="sk-bone orq-bone-sub" />
          )}
        </p>
      </header>
      <dl className="orq-rows">
        <Row label={text.draft.role} source={title ? text.draft.fromRequest : null}>
          {title ? (
            <span key={title} className="e-enter">
              {title}
            </span>
          ) : (
            <i className="sk-bone orq-bone" />
          )}
        </Row>
        <Row label={text.draft.team} source={teamName ? text.draft.fromRequest : null}>
          {!known ? (
            <i className="sk-bone orq-bone-short" />
          ) : teamName ? (
            <span key={teamName} className="e-enter">
              {teamName}
            </span>
          ) : (
            <Missing asking={false} />
          )}
        </Row>
        {outlineRows}
        {opening
          ? extraQuestions(opening, pieces).map((question) =>
              questionRow(question, question.field ?? question.question),
            )
          : null}
        <Row
          label={text.draft.stages}
          source={opening && opening.stages.length > 0 ? text.draft.fromProcess : null}
        >
          {opening && opening.stages.length > 0 ? (
            <span className="orq-stages e-enter">
              {opening.stages.map((stage) =>
                stage.owner === 'agent' ? (
                  <AiTag key={stage.key}>{interpolate(text.draft.aiStage, { name: stage.name })}</AiTag>
                ) : (
                  <span key={stage.key} className="e-chip">
                    {stage.name}
                  </span>
                ),
              )}
            </span>
          ) : (
            <i className="orq-dash" />
          )}
        </Row>
      </dl>
      {draft.summary ? (
        <section className="orq-about e-enter">
          <h3 className="orq-key">{text.draft.about}</h3>
          <p>
            <StreamText text={draft.summary} onDone={onAboutDone} />
          </p>
          <AiTag>
            <span className="orq-about-by">
              <AiMark />
              {text.draft.aboutBy}
            </span>
          </AiTag>
        </section>
      ) : null}
      <footer className="orq-draft-foot">
        <TeamIcon aria-hidden="true" />
        {text.draft.approver}
      </footer>
    </article>
  )
}

export function QuestionCard({
  question,
  index,
  total,
  busy,
  onAnswer,
  onPreview,
}: {
  question: IntakeQuestion
  index: number
  total: number
  busy: boolean
  onAnswer: (answer: string) => void
  onPreview: (value: string | null) => void
}) {
  const [chosen, setChosen] = useState<number | null>(null)
  const [writing, setWriting] = useState(false)
  const [own, setOwn] = useState('')
  const headingId = useId()
  const otherId = useId()
  const suggested = question.suggestion?.option ?? null
  const choose = (option: string, position: number) => {
    if (busy || chosen !== null) return
    setChosen(position)
    onPreview(null)
    onAnswer(option)
  }
  const sendOwn = (event: FormEvent) => {
    event.preventDefault()
    if (busy || !own.trim()) return
    onAnswer(own.trim())
  }
  return (
    <section className="orq-question e-card e-rise" aria-labelledby={headingId}>
      <p className="orq-question-count">
        <AiMark />
        {interpolate(text.question.count, { index: String(index + 1), total: String(total) })}
      </p>
      <h3 id={headingId} className="orq-question-title">
        {question.question}
      </h3>
      <div className="orq-choices">
        {question.options.map((option, position) => (
          <button
            key={option}
            type="button"
            className={[
              'e-choice',
              'e-enter',
              position === suggested ? 'is-suggested' : '',
              chosen === position ? 'is-on' : '',
            ]
              .filter(Boolean)
              .join(' ')}
            style={{ animationDelay: `${position * 60}ms` }}
            disabled={busy || (chosen !== null && chosen !== position)}
            aria-pressed={chosen === position}
            onMouseEnter={() => onPreview(option)}
            onMouseLeave={() => onPreview(null)}
            onFocus={() => onPreview(option)}
            onBlur={() => onPreview(null)}
            onClick={() => choose(option, position)}
          >
            <span>{option}</span>
            {position === suggested && question.suggestion ? (
              <>
                <span className="e-choice-why">{question.suggestion.reason}</span>
                <span className="e-choice-badge">{text.question.suggested}</span>
              </>
            ) : null}
          </button>
        ))}
      </div>
      {writing ? (
        <form className="orq-own" onSubmit={sendOwn}>
          <label htmlFor={otherId} className="e-visually-hidden">
            {text.question.otherLabel}
          </label>
          <input
            id={otherId}
            className="e-control e-control-md e-input"
            value={own}
            maxLength={1000}
            readOnly={busy}
            onChange={(event) => setOwn(event.target.value)}
          />
          <Button type="submit" size="sm" variant="primary" disabled={busy || !own.trim()}>
            {text.question.otherSend}
          </Button>
        </form>
      ) : null}
      <div className="orq-question-foot">
        {writing ? (
          <span />
        ) : (
          <Button
            size="sm"
            variant="quiet"
            disabled={busy || chosen !== null}
            onClick={() => setWriting(true)}
          >
            <PencilSimpleIcon aria-hidden="true" />
            {text.question.other}
          </Button>
        )}
        <Button
          size="sm"
          variant="quiet"
          disabled={busy || chosen !== null}
          onClick={() => onAnswer(text.question.skipAnswer)}
        >
          {text.question.skip}
        </Button>
      </div>
    </section>
  )
}

export function ReadyCard({
  opening,
  onAnother,
  approves = false,
  base = '/openings',
}: {
  opening: RequestedOpening
  onAnother: () => void
  approves?: boolean
  base?: string
}) {
  const heading = useRef<HTMLHeadingElement>(null)
  const headingId = useId()
  useEffect(() => {
    heading.current?.focus()
  }, [])
  return (
    <section className="orq-ready e-card e-rise" aria-labelledby={headingId}>
      <h3 ref={heading} id={headingId} className="orq-ready-title" tabIndex={-1}>
        <span className="orq-ready-icon">
          <Check aria-hidden="true" />
        </span>
        {text.ready.title}
      </h3>
      <p>{approves ? text.ready.yourBody : text.ready.body}</p>
      <div className="orq-ready-actions">
        <ButtonLink to={`${base}/${opening.id}`} variant="primary">
          {approves ? text.ready.yourSee : text.ready.see}
        </ButtonLink>
        <Button variant="quiet" onClick={onAnother}>
          {text.ready.another}
        </Button>
      </div>
    </section>
  )
}

export function OpeningRequestPage({ back = '/openings' }: { back?: string }) {
  const {
    value,
    setValue,
    phase,
    opening,
    pieces,
    pending,
    current,
    total,
    work,
    failure,
    preview,
    setPreview,
    flashed,
    toast,
    resumed,
    approves,
    elsewhere,
    sent,
    send,
    answer,
    reset,
    aboutShown,
  } = useOpeningRequest(back)

  useEffect(() => {
    document.title = pageTitle(text.title)
  }, [])

  if (elsewhere !== null)
    return <Navigate to={`/openings/new?opening=${encodeURIComponent(elsewhere)}`} replace />
  return (
    <>
      <header className="e-top">
        <nav className="orq-crumbs" aria-label={text.crumbs}>
          <Link to={back}>{text.back}</Link>
          <CaretRight aria-hidden="true" />
          <span aria-current="page">{text.current}</span>
        </nav>
      </header>
      <div className="orq-body">
        <section className="orq-left">
          <div>
            <h1 className="orq-title">{text.title}</h1>
            <p className="orq-lead">
              {resumed && opening && !opening.draft
                ? interpolate(text.resumeLead, { title: opening.title })
                : text.lead}
            </p>
          </div>
          {resumed ? null : (
            <Composer
              value={value}
              onChange={setValue}
              onSubmit={send}
              label={text.label}
              sendLabel={text.send}
              placeholder={text.placeholder}
              hint={text.sendHint}
              minLength={openingRequestMinLength}
              maxLength={openingRequestMaxLength}
              busy={phase === 'reading'}
              locked={sent}
              autoFocus
            />
          )}
          {!sent && value.trim() === '' ? <Examples onPick={setValue} /> : null}
          <p className={failure ? 'orq-error' : 'e-visually-hidden'} role="status">
            {failure ? text.failed[failure] : ''}
          </p>
          {work ? (
            <AiWork
              key={work.label}
              working={work.startedAt !== null}
              label={work.label}
              doneLabel={work.doneLabel}
              startedAt={work.startedAt}
              seconds={work.seconds}
              steps={work.steps}
            />
          ) : null}
          {current ? (
            <QuestionCard
              key={current.id}
              question={current}
              index={total - pending.length}
              total={total}
              busy={phase === 'answering'}
              onAnswer={(reply) => answer(current, reply)}
              onPreview={(next) => setPreview(next ? { questionId: current.id, value: next } : null)}
            />
          ) : null}
          {phase === 'ready' && opening ? (
            <ReadyCard opening={opening} onAnother={reset} approves={approves} base={back} />
          ) : null}
        </section>
        <section className="orq-right">
          {sent ? (
            <DraftCard
              opening={opening}
              asking={current?.id ?? null}
              preview={preview}
              flashed={flashed}
              pieces={pieces}
              sent={phase === 'ready'}
              approves={approves}
              onAboutDone={aboutShown}
            />
          ) : (
            <DraftOutline />
          )}
        </section>
      </div>
      {toast ? (
        <div className="e-toast" role="status">
          {approves ? text.ready.yourToast : text.ready.toast}
        </div>
      ) : null}
    </>
  )
}
