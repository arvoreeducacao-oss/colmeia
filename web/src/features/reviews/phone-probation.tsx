import { type FormEvent, type ReactNode, useMemo, useState } from 'react'
import { Navigate } from 'react-router'
import { announceChange, useResource } from '../../api/use-resource.js'
import { formatCalendarDate, interpolate, plural } from '../../i18n/format.js'
import { haptic } from '../../phone/app-bridge.js'
import { usePhoneNotice } from '../../phone/frame.js'
import { useGoBack } from '../../phone/go-back.js'
import { HelpSheet } from '../../phone/help-sheet.js'
import { PhoneGroup, PhoneRow } from '../../phone/rows.js'
import { PhoneTrouble } from '../../phone/trouble.js'
import { useSession } from '../../session/session-context.js'
import { PageHeader } from '../../shell/page-header.js'
import { AiMark } from '../../ui/ai.js'
import { AlertDialog } from '../../ui/alert-dialog.js'
import { Avatar } from '../../ui/avatar.js'
import { Bone } from '../../ui/bone.js'
import { Button } from '../../ui/button.js'
import { Dialog } from '../../ui/dialog.js'
import { FieldLabel, FieldNotes, useFieldIds } from '../../ui/field.js'
import { HoldNote } from '../../ui/hold.js'
import { Textarea } from '../../ui/input.js'
import { StatusDot } from '../../ui/status-dot.js'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../../ui/tabs.js'
import { memberRoute } from '../people/team-routes.js'
import {
  type Checkpoint,
  cancelProbation,
  type Decision,
  decideCheckpoint,
  type Hiring,
  isForbidden,
  loadProbationOf,
  type ProbationDetail,
} from './probation-api.js'
import { probationMessages } from './probation-messages.js'
import { awaitsDecision, decisionError, defaultCheckpoint, isLast, signalDot } from './probation-panel.js'

const panel = probationMessages.panel
const decision = probationMessages.decision
const cancel = probationMessages.cancel
const t = probationMessages.phone

type Saved = (detail: ProbationDetail, notice: string) => void

const nameOf = ({ person }: ProbationDetail) => person?.preferredName ?? person?.name ?? ''
const momentOf = (value: string) => formatCalendarDate(value.slice(0, 10))

function Hero({ detail }: { detail: ProbationDetail }) {
  const { person, day, lastDay, status, closedAt, endsOn } = detail
  if (!person) return null
  const where =
    status === 'open'
      ? interpolate(t.day, { day, last: lastDay })
      : interpolate(panel.closedOn, {
          status: probationMessages.situation[status],
          date: closedAt ? momentOf(closedAt) : formatCalendarDate(endsOn),
        })
  return (
    <div className="mbr-hero">
      <Avatar name={person.name} personId={person.id} size="lg" />
      <div>
        <p className="tr-name">{person.name}</p>
        <p className="phn-own-position">{[person.positionTitle, where].filter(Boolean).join(', ')}</p>
      </div>
    </div>
  )
}

function ByAi({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="tr-ai">
      <h2>
        <AiMark />
        {title}
      </h2>
      <p className="e-copyable">{children}</p>
    </section>
  )
}

function Reading({ checkpoint }: { checkpoint: Checkpoint }) {
  const { reading, status } = checkpoint
  if (!reading)
    return <p className="mbr-none">{status === 'asking' ? panel.noReadingYet : panel.noReading}</p>
  return (
    <>
      <ByAi title={panel.summary}>{reading.summary}</ByAi>
      {reading.risk && reading.riskReason ? <ByAi title={panel.riskReason}>{reading.riskReason}</ByAi> : null}
      {reading.suggestion && status !== 'decided' ? (
        <ByAi title={panel.suggestion}>{reading.suggestion}</ByAi>
      ) : null}
      {reading.rows.length > 0 ? (
        <PhoneGroup id={`tr-rows-${checkpoint.day}`} title={panel.title}>
          <ul className="phn-rows tr-topics">
            {reading.rows.map(({ topic, today, atHiring, signal }) => (
              <li key={topic}>
                <PhoneRow
                  whole
                  title={topic}
                  detail={
                    <>
                      <span>{interpolate(t.today, { text: today })}</span>
                      <span>{interpolate(t.atHiring, { text: atHiring ?? panel.noHiringNote })}</span>
                    </>
                  }
                  aside={
                    <span className="mbr-state">
                      <StatusDot status={signalDot[signal]} />
                      {panel.signal[signal]}
                    </span>
                  }
                />
              </li>
            ))}
          </ul>
        </PhoneGroup>
      ) : null}
    </>
  )
}

function Answers({ checkpoint }: { checkpoint: Checkpoint }) {
  const [openId, setOpenId] = useState<string | null>(null)
  const { checkins, held, day } = checkpoint
  if (checkins.length === 0) return null
  const opened = checkins.find(({ respondent }) => respondent === openId)
  return (
    <PhoneGroup id={`tr-answers-${day}`} title={panel.answers}>
      <ul className="phn-rows">
        {checkins.map(({ respondent, person, askedAt, answeredAt, answer }) => (
          <li key={respondent}>
            <PhoneRow
              title={
                person ? `${panel.respondent[respondent]}, ${person.name}` : panel.respondent[respondent]
              }
              detail={
                answer
                  ? answeredAt
                    ? interpolate(t.answered, { date: momentOf(answeredAt) })
                    : t.answeredSometime
                  : askedAt
                    ? panel.waitingAnswer
                    : held
                      ? panel.notApproved
                      : panel.notAsked
              }
              onOpen={answer ? () => setOpenId(respondent) : undefined}
            />
          </li>
        ))}
      </ul>
      <Dialog
        open={opened !== undefined}
        onClose={() => setOpenId(null)}
        title={opened ? (opened.person?.name ?? panel.respondent[opened.respondent]) : panel.answers}
      >
        <p className="tr-answer e-copyable">{opened?.answer}</p>
      </Dialog>
    </PhoneGroup>
  )
}

function Decided({ checkpoint }: { checkpoint: Checkpoint }) {
  const { decision: made, decidedBy, decidedAt, decisionNote, day } = checkpoint
  if (!made) return null
  return (
    <PhoneGroup id={`tr-decided-${day}`} title={interpolate(decision.title, { day })}>
      <PhoneRow
        whole
        title={decision.decided[made]}
        detail={
          decidedBy && decidedAt
            ? interpolate(decision.decidedBy, { name: decidedBy.name, date: momentOf(decidedAt) })
            : null
        }
      />
      {decisionNote ? <p className="mbr-none e-copyable">{decisionNote}</p> : null}
    </PhoneGroup>
  )
}

function CheckpointPart({ checkpoint }: { checkpoint: Checkpoint }) {
  const { status, held, askOn, dueOn } = checkpoint
  if (status === 'scheduled')
    return (
      <p className="mbr-none">
        {interpolate(held ? panel.held : panel.scheduled, {
          date: formatCalendarDate(askOn),
          due: formatCalendarDate(dueOn),
        })}
      </p>
    )
  return (
    <>
      <Reading checkpoint={checkpoint} />
      {status === 'missed' ? <p className="mbr-none">{panel.missed}</p> : null}
      {status === 'closed' ? <p className="mbr-none">{panel.closed}</p> : null}
      <Decided checkpoint={checkpoint} />
      <Answers checkpoint={checkpoint} />
    </>
  )
}

function Since({ activity }: { activity: ProbationDetail['activity'] }) {
  const talks = [
    plural(activity.oneOnOnes, panel.oneOnOnes),
    activity.lastOneOnOneAt
      ? interpolate(panel.lastOneOnOne, { date: momentOf(activity.lastOneOnOneAt) })
      : null,
    plural(activity.feedbacksReceived, panel.feedbacks),
  ].filter(Boolean)
  const line = talks.join(', ')
  return (
    <PhoneGroup
      id="tr-since"
      title={panel.activity}
      aside={<HelpSheet label={t.counted} text={panel.activityHelp} />}
    >
      <p className="mbr-none">{`${line.charAt(0).toUpperCase()}${line.slice(1)}.`}</p>
    </PhoneGroup>
  )
}

const scored = (stage: string, score: number | null) =>
  score === null ? stage : `${stage}, ${interpolate(panel.score, { score: score.toLocaleString('pt-BR') })}`

function Selection({ hiring }: { hiring: Hiring | null }) {
  return (
    <PhoneGroup id="tr-hiring" title={panel.hiring}>
      {hiring ? (
        <>
          <p className="mbr-none">{interpolate(panel.hiringFor, { opening: hiring.openingTitle })}</p>
          <ul className="phn-rows">
            {hiring.screening ? (
              <li>
                <PhoneRow
                  whole
                  title={scored(panel.screening, hiring.screening.score)}
                  detail={hiring.screening.summary}
                />
              </li>
            ) : null}
            {hiring.trials.map(({ kind, stage, score, summary }) => (
              <li key={`${kind}-${stage}`}>
                <PhoneRow whole title={scored(stage || panel.trial[kind], score)} detail={summary} />
              </li>
            ))}
          </ul>
        </>
      ) : (
        <p className="mbr-none">{panel.noHiring}</p>
      )}
    </PhoneGroup>
  )
}

function CancelForm({ detail, onSaved }: { detail: ProbationDetail; onSaved: Saved }) {
  const [open, setOpen] = useState(false)
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const ids = useFieldIds({ label: cancel.reason, hint: cancel.reasonHint })
  if (!detail.canCancel) return null
  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (busy || reason.trim() === '') return
    setBusy(true)
    setFailed(false)
    try {
      onSaved(await cancelProbation(detail.id, reason.trim()), t.cancelled)
    } catch {
      haptic('wrong')
      setFailed(true)
      setBusy(false)
    }
  }
  return (
    <>
      <Button className="mbr-more" variant="tertiary" onClick={() => setOpen(true)}>
        {cancel.open}
      </Button>
      <Dialog open={open} onClose={() => setOpen(false)} title={cancel.title} description={cancel.text}>
        <form className="tr-cancel" onSubmit={(event) => void submit(event)}>
          <div className="e-field">
            <FieldLabel ids={ids} label={cancel.reason} />
            <Textarea
              id={ids.controlId}
              rows={3}
              maxLength={500}
              value={reason}
              aria-describedby={ids.describedBy}
              onChange={(event) => setReason(event.target.value)}
            />
            <FieldNotes ids={ids} hint={cancel.reasonHint} />
          </div>
          <div className="phn-sheet-actions">
            <HoldNote />
            {failed ? (
              <p className="e-field-error" role="alert">
                {cancel.failure}
              </p>
            ) : null}
            <Button type="submit" variant="primary" sends disabled={busy || reason.trim() === ''}>
              {busy ? decision.saving : cancel.confirm}
            </Button>
          </div>
        </form>
      </Dialog>
    </>
  )
}

function useDecision(detail: ProbationDetail, checkpoint: Checkpoint, onSaved: Saved) {
  const [note, setNote] = useState('')
  const [ending, setEnding] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const last = isLast(detail, checkpoint)
  const send = async (choice: Decision) => {
    if (busy) return
    setBusy(true)
    setError(null)
    try {
      const saved = await decideCheckpoint(detail.id, checkpoint.day, {
        decision: choice,
        note: note.trim() || undefined,
      })
      onSaved(saved, choice === 'end' ? t.ended : last ? t.confirmed : t.continued)
    } catch (caught) {
      haptic('wrong')
      setError(decisionError(caught))
      setBusy(false)
    }
  }
  return { note, setNote, ending, setEnding, busy, error, setError, last, send }
}

function DecisionPart({
  detail,
  checkpoint,
  onSaved,
  children,
}: {
  detail: ProbationDetail
  checkpoint: Checkpoint
  onSaved: Saved
  children: ReactNode
}) {
  const { note, setNote, ending, setEnding, busy, error, setError, last, send } = useDecision(
    detail,
    checkpoint,
    onSaved,
  )
  const ids = useFieldIds({ label: decision.note, hint: decision.noteHint })
  const late = checkpoint.dueOn < new Date().toISOString().slice(0, 10)
  const due = { date: formatCalendarDate(checkpoint.dueOn) }
  return (
    <>
      <div className="tr-note e-field">
        <FieldLabel ids={ids} label={decision.note} />
        <Textarea
          id={ids.controlId}
          rows={3}
          maxLength={2000}
          value={note}
          aria-describedby={ids.describedBy}
          onChange={(event) => setNote(event.target.value)}
        />
        <FieldNotes ids={ids} hint={decision.noteHint} />
      </div>
      {children}
      <div className="phn-send tr-decide">
        {error && !ending ? (
          <p className="e-field-error" role="alert">
            {error}
          </p>
        ) : null}
        <p className="tr-due">
          {late ? <StatusDot status="risk" /> : null}
          {interpolate(late ? decision.overdue : decision.due, due)}
        </p>
        <Button variant="primary" sends disabled={busy} onClick={() => void send('continue')}>
          {busy && !ending ? decision.saving : last ? decision.confirm : decision.continue}
        </Button>
        <Button
          sends
          disabled={busy}
          onClick={() => {
            haptic('tap')
            setError(null)
            setEnding(true)
          }}
        >
          {decision.end}
        </Button>
      </div>
      <AlertDialog
        open={ending}
        onOpenChange={(open) => {
          setEnding(open)
          if (!open) setError(null)
        }}
        title={interpolate(decision.endTitle, { name: nameOf(detail) })}
        text={decision.endText}
        confirmLabel={decision.endConfirm}
        cancelLabel={decision.back}
        busy={busy}
        error={error}
        onConfirm={() => void send('end')}
      />
    </>
  )
}

export function TrialView({ detail, onSaved }: { detail: ProbationDetail; onSaved: Saved }) {
  const [selected, setSelected] = useState(() => defaultCheckpoint(detail))
  const { checkpoints } = detail
  const checkpoint = checkpoints.find(({ day }) => day === selected) ?? checkpoints[0]
  const rest = (
    <>
      <Since activity={detail.activity} />
      <Selection hiring={detail.hiring} />
    </>
  )
  const foot = (
    <>
      <p className="tr-readers">{panel.whoReadsText}</p>
      <CancelForm detail={detail} onSaved={onSaved} />
    </>
  )
  return (
    <div className="phn-page">
      <PageHeader title={interpolate(probationMessages.today.title, { name: nameOf(detail) })} />
      <Hero detail={detail} />
      {detail.status === 'cancelled' && detail.cancelReason ? (
        <p className="mbr-none">{interpolate(cancel.cancelled, { reason: detail.cancelReason })}</p>
      ) : null}
      {checkpoints.length > 1 && checkpoint ? (
        <Tabs
          className="mbr-tabs"
          value={String(checkpoint.day)}
          onValueChange={(day) => {
            haptic('pick')
            setSelected(Number(day))
          }}
        >
          <TabsList aria-label={panel.checkpoints}>
            {checkpoints.map(({ day }) => (
              <TabsTrigger key={day} value={String(day)}>
                {interpolate(panel.checkpointTab, { day })}
              </TabsTrigger>
            ))}
          </TabsList>
          <TabsContent value={String(checkpoint.day)}>
            <CheckpointPart checkpoint={checkpoint} />
          </TabsContent>
        </Tabs>
      ) : checkpoint ? (
        <CheckpointPart checkpoint={checkpoint} />
      ) : null}
      {rest}
      {checkpoint && awaitsDecision(detail, checkpoint) ? (
        <DecisionPart key={checkpoint.day} detail={detail} checkpoint={checkpoint} onSaved={onSaved}>
          {foot}
        </DecisionPart>
      ) : (
        foot
      )}
    </div>
  )
}

function TrialBones() {
  return (
    <div role="status" aria-live="polite" aria-busy="true">
      <span className="e-visually-hidden">{panel.loading}</span>
      <div className="phn-bones" aria-hidden="true">
        <div className="mbr-hero">
          <Bone className="mbr-bone-photo" />
          <div>
            <Bone width="148px" height={18} />
            <Bone width="196px" height={12} />
          </div>
        </div>
        <Bone className="mbr-bone-tabs" />
        {['a', 'b', 'c', 'd'].map((row) => (
          <div key={row} className="phn-row">
            <span className="phn-row-text">
              <Bone width="44%" height={14} />
              <Bone width="82%" height={11} />
            </span>
          </div>
        ))}
      </div>
    </div>
  )
}

export function PhoneTrialPage({ personId }: { personId: string }) {
  const session = useSession()
  const notify = usePhoneNotice()
  const goBack = useGoBack(memberRoute(personId))
  const resource = useResource(useMemo(() => loadProbationOf(personId, session), [personId, session]))
  if (resource.status === 'loading') return <TrialBones />
  if (resource.status === 'error' && !isForbidden(resource.error))
    return (
      <>
        <PageHeader title={probationMessages.list.title} />
        <PhoneTrouble {...panel.failure} onRetry={() => resource.retry?.()} />
      </>
    )
  if (resource.status === 'error' || !resource.data) return <Navigate replace to={memberRoute(personId)} />
  return (
    <TrialView
      detail={resource.data}
      onSaved={(_, notice) => {
        haptic('done')
        announceChange()
        notify({ text: notice, tone: 'ok' })
        goBack()
      }}
    />
  )
}
