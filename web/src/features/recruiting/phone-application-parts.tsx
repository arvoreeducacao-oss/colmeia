import type { Icon } from '@phosphor-icons/react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useResource } from '../../api/use-resource.js'
import { interpolate, plural } from '../../i18n/format.js'
import { haptic } from '../../phone/app-bridge.js'
import { usePhoneNotice } from '../../phone/frame.js'
import { PhoneLoading } from '../../phone/loading.js'
import { MessageField } from '../../phone/message-field.js'
import { PhoneGroup, PhoneRow } from '../../phone/rows.js'
import { PhoneTrouble } from '../../phone/trouble.js'
import { TeamIcon } from '../../ui/bar-icons.js'
import { Bone } from '../../ui/bone.js'
import { HoldNote } from '../../ui/hold.js'
import {
  CheckCircleIcon,
  CodeIcon,
  ExamIcon,
  PhoneCallIcon,
  QuestionIcon,
  VideoCameraIcon,
  WarningIcon,
  XCircleIcon,
} from '../../ui/icons.js'
import { interviewRecordingPath } from './api/client.js'
import type { Application, ConversationHold, Interview, TranscriptLine } from './api/schemas.js'
import {
  canOpenRecording,
  lineAt,
  metOf,
  momentRoute,
  otherInterviews,
  partRoute,
  whoDecides,
} from './application-model.js'
import { clock, httpsOnly, interviewStatus } from './application-page.js'
import { codingAttemptsPath } from './coding.js'
import { groupMessages, talkHint, talkTitle, whoTalks } from './conversation-panel.js'
import { formatCriterionScore, formatDuration, formatScore, formatWhen } from './format.js'
import { timelineDetail, timelineTitle } from './journey.js'
import { MessageText } from './message-text.js'
import { messages } from './messages.js'
import { minutes, sentenceStart } from './my-openings-page.js'
import { firstName } from './opening-page.js'
import { useRecruiting } from './recruiting-context.js'
import { trialCallsPath } from './sales-call.js'

const text = messages.application
const t = text.phone
const mine = messages.mine
const longestRequest = 2000

const ended = (sentence: string) => (/[.!?…]$/.test(sentence) ? sentence : `${sentence}.`)

const listed = (...parts: (string | null)[]) => parts.filter(Boolean).join(', ')

const dated = (at: string, now: Date) => formatWhen(at, now).replace(/^em /, '')

export function interviewLine(interview: Interview, now: Date): string {
  return listed(
    interview.stage,
    dated(interview.startsAt, now),
    minutes(interview.durationSeconds),
    interview.interviewers.length > 0
      ? interpolate(text.interviews.with, { names: interview.interviewers.join(', ') })
      : null,
  )
}

export function Reading({
  interview,
  application,
  viewerId,
  now,
}: {
  interview: Interview
  application: Application
  viewerId: string
  now: Date
}) {
  const decider = whoDecides(application, interview, viewerId)
  const { verdict } = interview
  return (
    <PhoneGroup id="cdt-reading" title={t.reading}>
      <div className="cdt-text">
        <p className="opn-when">{interviewLine(interview, now)}</p>
        <p className="opn-told e-copyable">{interview.summary}</p>
        {verdict ? (
          <p className="opn-suggests">
            <b>{mine.suggestionShort[verdict.suggestion]}.</b>
            {verdict.reason ? ` ${ended(sentenceStart(verdict.reason))}` : null}
            {decider ? ` ${mine.deciderLine[decider]}.` : null}
          </p>
        ) : null}
      </div>
    </PhoneGroup>
  )
}

const evidenceIcons: Record<Interview['criteria'][number]['evidence'], Icon> = {
  shown: CheckCircleIcon,
  not_shown: XCircleIcon,
  unclear: QuestionIcon,
}

const signalIcons: Record<Interview['signals'][number]['kind'], Icon> = {
  strength: CheckCircleIcon,
  concern: WarningIcon,
  to_check: QuestionIcon,
}

function seekRoute(page: string, interview: Interview, at: number | null): string | undefined {
  return at !== null && canOpenRecording(interview)
    ? partRoute(page, 'recording', { interview: interview.id, at })
    : undefined
}

const minuteOf = (at: number | null) => (at === null ? null : interpolate(t.minute, { time: clock(at) }))

export function Requirements({ interview, page }: { interview: Interview; page: string }) {
  if (interview.criteria.length === 0) return null
  return (
    <PhoneGroup
      id="cdt-requirements"
      title={t.requirements}
      aside={<span className="phn-group-count">{interpolate(t.metOf, metOf(interview.criteria))}</span>}
    >
      <ul className="phn-rows with-icons">
        {interview.criteria.map((row) => {
          const Mark = evidenceIcons[row.evidence]
          return (
            <li key={row.criterion}>
              <PhoneRow
                whole
                leading={
                  <Mark
                    className={`cdt-mark is-${row.evidence}`}
                    weight={row.evidence === 'unclear' ? 'bold' : 'fill'}
                    aria-hidden="true"
                  />
                }
                title={row.criterion}
                detail={
                  <span className="opn-lines">
                    <span className={row.evidence === 'shown' ? 'e-visually-hidden' : undefined}>
                      {ended(sentenceStart(text.interviews.evidence[row.evidence]))}
                    </span>
                    <span>{row.note}</span>
                    {minuteOf(row.atSeconds) ? <span>{minuteOf(row.atSeconds)}</span> : null}
                  </span>
                }
                to={seekRoute(page, interview, row.atSeconds)}
              />
            </li>
          )
        })}
      </ul>
    </PhoneGroup>
  )
}

export function Signals({ interview, page }: { interview: Interview; page: string }) {
  if (interview.signals.length === 0) return null
  return (
    <PhoneGroup id="cdt-signals" title={text.interviews.signals}>
      <ul className="phn-rows with-icons cdt-signals">
        {interview.signals.map((signal) => {
          const Mark = signalIcons[signal.kind]
          return (
            <li key={`${signal.kind}:${signal.text}`}>
              <PhoneRow
                whole
                leading={
                  <Mark
                    className={`cdt-mark is-${signal.kind}`}
                    weight={signal.kind === 'to_check' ? 'bold' : 'fill'}
                    aria-hidden="true"
                  />
                }
                title={signal.text}
                detail={listed(text.interviews.signalKinds[signal.kind], minuteOf(signal.atSeconds))}
                to={seekRoute(page, interview, signal.atSeconds)}
              />
            </li>
          )
        })}
      </ul>
    </PhoneGroup>
  )
}

export function Watch({ interview, page }: { interview: Interview; page: string }) {
  if (!canOpenRecording(interview))
    return interview.recording === 'done' ? (
      <p className="mbr-none cdt-none">{text.interviews.restricted}</p>
    ) : null
  const what = interview.video ? (interview.transcript ? 'both' : 'video') : 'transcript'
  return (
    <div className="cdt-watch">
      <PhoneRow title={t.watch[what]} to={partRoute(page, 'recording', { interview: interview.id })} />
    </div>
  )
}

export function ReadingPart(props: {
  interview: Interview
  application: Application
  page: string
  viewerId: string
  now: Date
}) {
  return (
    <>
      <Reading {...props} />
      <Requirements {...props} />
      <Signals {...props} />
      <Watch {...props} />
    </>
  )
}

function Lines({
  lines,
  marked,
  onPlay,
}: {
  lines: readonly TranscriptLine[]
  marked: number | null
  onPlay?: (seconds: number) => void
}) {
  const list = useRef<HTMLOListElement>(null)
  useEffect(() => {
    if (marked !== null) list.current?.children[marked]?.scrollIntoView({ block: 'center' })
  }, [marked])
  return (
    <ol ref={list} className="cdt-lines" aria-label={text.interviews.transcript}>
      {lines.map((line, index) => {
        const time = clock(line.atSeconds)
        return (
          <li
            key={`${line.atSeconds}:${line.speaker}:${line.text.slice(0, 24)}`}
            className={index === marked ? 'cdt-line is-marked' : 'cdt-line'}
            aria-current={index === marked ? 'true' : undefined}
          >
            {onPlay ? (
              <button
                type="button"
                className="cdt-time"
                aria-label={interpolate(text.interviews.seek, { time })}
                onClick={() => {
                  haptic('tap')
                  onPlay(line.atSeconds)
                }}
              >
                {time}
              </button>
            ) : (
              <span className="cdt-time">{time}</span>
            )}
            <p className="e-copyable">
              <b>{line.speaker}</b>
              {line.text}
            </p>
          </li>
        )
      })}
    </ol>
  )
}

const lineBones = ['88%', '64%', '92%', '76%', '58%'] as const

function Transcript({
  interview,
  seconds,
  onPlay,
}: {
  interview: Interview
  seconds: number | null
  onPlay?: (seconds: number) => void
}) {
  const { client } = useRecruiting()
  const resource = useResource(
    useCallback(() => client.getInterviewTranscript(interview.id), [client, interview.id]),
  )
  if (resource.status === 'error')
    return <PhoneTrouble {...t.transcriptFailure} onRetry={() => resource.retry?.()} />
  if (resource.status === 'loading')
    return (
      <PhoneLoading label={text.interviews.transcriptLoading}>
        <div className="phn-bones cdt-lines" aria-hidden="true">
          {lineBones.map((width) => (
            <div key={width} className="cdt-line">
              <span className="cdt-time">
                <Bone width="34px" height={12} />
              </span>
              <span className="cdt-bones">
                <Bone width="30%" height={12} />
                <Bone width={width} height={14} />
              </span>
            </div>
          ))}
        </div>
      </PhoneLoading>
    )
  const { data } = resource
  return (
    <Lines
      lines={data}
      marked={seconds === null || data.length === 0 ? null : lineAt(data, seconds)}
      onPlay={onPlay}
    />
  )
}

export function RecordingPart({
  interview,
  at,
  now,
}: {
  interview: Interview
  at: number | null
  now: Date
}) {
  const video = useRef<HTMLVideoElement>(null)
  const [seconds, setSeconds] = useState(at)
  const play = (next: number) => {
    setSeconds(next)
    const player = video.current
    if (!player) return
    player.currentTime = next
    player.play().catch(() => undefined)
  }
  return (
    <>
      <p className="phn-summary">{interviewLine(interview, now)}</p>
      {interview.video ? (
        <div className="cdt-video">
          {/* biome-ignore lint/a11y/useMediaCaption: the transcript below the player is the text of this recording */}
          <video
            ref={video}
            controls
            playsInline
            preload="metadata"
            src={`${interviewRecordingPath(interview.id)}${at === null ? '' : `#t=${at}`}`}
            aria-label={interpolate(text.interviews.video, { stage: interview.stage })}
          />
        </div>
      ) : null}
      {interview.transcript ? (
        <Transcript interview={interview} seconds={seconds} onPlay={interview.video ? play : undefined} />
      ) : null}
    </>
  )
}

const ScoreAside = ({ value }: { value: number | null }) =>
  value === null ? null : (
    <span className="opn-count">
      <span className="e-visually-hidden">{text.score} </span>
      {formatScore(value)}
    </span>
  )

type Trial = Pick<Application['evidence']['calls'][number], 'checks' | 'criteria'>

function trialLines({ checks, criteria }: Trial): string[] {
  const missed = checks.filter(({ passed }) => !passed)
  return [
    checks.length > 0
      ? interpolate(messages.journey.details.criteria, {
          met: checks.length - missed.length,
          total: checks.length,
        })
      : null,
    missed.length > 0 ? interpolate(t.missed, { what: missed.map((check) => check.text).join(', ') }) : null,
    criteria.length > 0
      ? criteria.map(({ label, score }) => `${label} ${formatCriterionScore(score)}`).join(', ')
      : null,
  ].filter((line) => line !== null)
}

const Detail = ({ lines }: { lines: readonly string[] }) => (
  <span className="opn-lines">
    {lines.map((line) => (
      <span key={line}>{line}</span>
    ))}
  </span>
)

export function Proofs({
  application,
  page,
  base,
  now,
}: {
  application: Application
  page: string
  base: string
  now: Date
}) {
  const { evidence, opening } = application
  const coding = evidence.coding ?? []
  const others = otherInterviews(application)
  const { assessment, groupSession } = evidence
  const none =
    evidence.calls.length + coding.length + others.length === 0 && !assessment && groupSession === null
  if (none) return null
  return (
    <PhoneGroup id="cdt-proofs" title={text.evidenceLabel}>
      <ul className="phn-rows with-icons">
        {others.map((interview) => (
          <li key={interview.id}>
            <PhoneRow
              whole
              leading={<VideoCameraIcon weight="bold" aria-hidden="true" />}
              title={interview.stage}
              detail={
                <Detail
                  lines={[
                    listed(
                      sentenceStart(dated(interview.startsAt, now)),
                      interview.interviewers.length > 0
                        ? interpolate(text.interviews.with, { names: interview.interviewers.join(', ') })
                        : null,
                    ),
                    interviewStatus(interview),
                  ]}
                />
              }
              to={
                interview.summary !== null
                  ? partRoute(page, 'reading', { interview: interview.id })
                  : canOpenRecording(interview)
                    ? partRoute(page, 'recording', { interview: interview.id })
                    : undefined
              }
            />
          </li>
        ))}
        {evidence.calls.map((call) => {
          const recording = httpsOnly(call.recordingUrl)
          return (
            <li key={call.id}>
              <PhoneRow
                whole
                leading={<PhoneCallIcon weight="bold" aria-hidden="true" />}
                title={call.scenario}
                detail={
                  <Detail
                    lines={[
                      listed(text.evidenceTabs.calls, formatDuration(call.durationSeconds)),
                      ...trialLines(call),
                    ]}
                  />
                }
                aside={<ScoreAside value={call.score} />}
                {...(recording
                  ? { href: recording }
                  : { to: trialCallsPath(opening.id, application.id, call.id, base) })}
              />
            </li>
          )
        })}
        {coding.map((trial) => (
          <li key={trial.id}>
            <PhoneRow
              whole
              leading={<CodeIcon weight="bold" aria-hidden="true" />}
              title={trial.name}
              detail={
                <Detail
                  lines={[
                    listed(text.evidenceTabs.coding, formatDuration(trial.durationSeconds)),
                    ...trialLines(trial),
                  ]}
                />
              }
              aside={<ScoreAside value={trial.score} />}
              to={codingAttemptsPath(opening.id, application.id, trial.id, base)}
            />
          </li>
        ))}
        {assessment ? (
          <li>
            <PhoneRow
              whole
              leading={<ExamIcon weight="bold" aria-hidden="true" />}
              title={assessment.name}
              detail={listed(
                text.evidenceTabs.assessment,
                assessment.durationMinutes ? plural(assessment.durationMinutes, text.durationMinutes) : null,
              )}
              aside={<ScoreAside value={assessment.score} />}
              to={partRoute(page, 'assessment')}
            />
          </li>
        ) : null}
        {groupSession ? (
          <li>
            <PhoneRow
              whole
              leading={<TeamIcon weight="bold" aria-hidden="true" />}
              title={text.evidenceTabs.group}
              detail={
                <Detail
                  lines={[
                    interpolate(text.group[groupSession.outcome], { name: firstName(groupSession.by.name) }),
                    ...(groupSession.notes ? [groupSession.notes] : []),
                  ]}
                />
              }
            />
          </li>
        ) : null}
      </ul>
    </PhoneGroup>
  )
}

export function AssessmentPart({
  assessment,
  name,
}: {
  assessment: NonNullable<Application['evidence']['assessment']>
  name: string
}) {
  return (
    <>
      <p className="phn-summary">
        {listed(
          assessment.score === null
            ? null
            : interpolate(messages.journey.details.score, { score: formatScore(assessment.score) }),
          assessment.durationMinutes ? plural(assessment.durationMinutes, text.durationMinutes) : null,
        )}
      </p>
      {assessment.answer ? (
        <PhoneGroup id="cdt-answer" title={text.answer}>
          <p className="cdt-text cdt-answer e-copyable">{assessment.answer}</p>
        </PhoneGroup>
      ) : null}
      {assessment.conversation.length > 0 ? (
        <PhoneGroup id="cdt-with-ai" title={text.conversation}>
          <ol className="phn-thread cdt-thread">
            {assessment.conversation.map((turn) => (
              <li
                key={`${turn.role}:${turn.text}`}
                className={turn.role === 'ai' ? 'phn-said is-mine' : 'phn-said'}
              >
                <span className="cdt-by">{turn.role === 'ai' ? text.ai : name}</span>
                <p className="phn-bubble e-copyable">{turn.text}</p>
              </li>
            ))}
          </ol>
        </PhoneGroup>
      ) : null}
    </>
  )
}

type Message = Application['evidence']['messages'][number]

export function Said({ items, candidate, now }: { items: readonly Message[]; candidate: string; now: Date }) {
  const groups = groupMessages(items, candidate)
  return groups.map((group, index) => (
    <li key={group.key} className={group.from === 'candidate' ? 'phn-said' : 'phn-said is-mine'}>
      <span className="cdt-by">
        {listed(
          group.author,
          dated(group.at, now),
          group.channel === groups[index - 1]?.channel ? null : text.talk.via[group.channel],
        )}
      </span>
      {group.items.map((message) => (
        <div key={message.id} className="phn-bubble cdt-bubble e-copyable">
          <MessageText value={message.text} />
        </div>
      ))}
    </li>
  ))
}

export const canAsk = (application: Application, hold: ConversationHold): boolean =>
  hold.takenOverBy === null && application.allowedActions.includes('reject_with_feedback')

export function TalkPart({
  application,
  hold,
  viewer,
  now,
  onAsk,
}: {
  application: Application
  hold: ConversationHold
  viewer: { id: string; name: string }
  now: Date
  onAsk: (request: string) => Promise<void>
}) {
  const notify = usePhoneNotice()
  const [value, setValue] = useState('')
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const end = useRef<HTMLDivElement>(null)
  const history = application.evidence.messages
  const count = history.length
  useEffect(() => {
    if (count > 0) end.current?.scrollIntoView({ block: 'end' })
  }, [count])
  const name = firstName(application.candidate.name)
  const talk = whoTalks(hold, viewer, history)
  const send = () => {
    setBusy(true)
    setFailed(false)
    onAsk(value.trim())
      .then(
        () => {
          haptic('done')
          setValue('')
          notify({ tone: 'ok', text: text.askSent })
        },
        () => {
          haptic('wrong')
          setFailed(true)
        },
      )
      .finally(() => setBusy(false))
  }
  return (
    <>
      <div className="cdt-text">
        <p className="cdt-who">{talkTitle(talk, name)}</p>
        <p className="opn-when">
          {talkHint(talk, name, now, application.closure !== null, text.talk.agentHint)}
        </p>
      </div>
      {count > 0 ? (
        <ol className="phn-thread cdt-thread" aria-label={interpolate(text.talk.thread, { name })}>
          <Said items={history} candidate={application.candidate.name} now={now} />
        </ol>
      ) : (
        <p className="mbr-none cdt-none">{interpolate(text.talk.empty, { name })}</p>
      )}
      <div ref={end} className="phn-thread-end" />
      {canAsk(application, hold) ? (
        <div className="phn-send opn-foot">
          <HoldNote />
          {failed ? (
            <p className="e-field-error" role="alert">
              {messages.actionFailed}
            </p>
          ) : null}
          <MessageField
            label={text.ask}
            placeholder={interpolate(text.askPlaceholder, { name })}
            sendLabel={messages.askSend}
            value={value}
            maxLength={longestRequest}
            busy={busy}
            onChange={setValue}
            onSend={send}
          />
        </div>
      ) : null}
    </>
  )
}

export function HistoryPart({
  application,
  page,
  now,
}: {
  application: Application
  page: string
  now: Date
}) {
  if (application.timeline.length === 0) return <p className="mbr-none cdt-none">{messages.journey.empty}</p>
  return (
    <ol className="phn-rows">
      {application.timeline.map((item) => (
        <li key={item.id}>
          <PhoneRow
            whole
            title={timelineTitle(item)}
            detail={
              <Detail
                lines={[
                  sentenceStart(dated(item.at, now)),
                  ...(timelineDetail(item) ? [(timelineDetail(item) ?? '').replaceAll(' · ', ', ')] : []),
                ]}
              />
            }
            to={momentRoute(page, application, item.target) ?? undefined}
          />
        </li>
      ))}
    </ol>
  )
}
