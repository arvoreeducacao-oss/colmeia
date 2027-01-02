import { FilePdf, LinkedinLogo } from '@phosphor-icons/react'
import { useCallback, useState } from 'react'
import { useParams, useSearchParams } from 'react-router'
import { ApiError } from '../../api/fetch-json.js'
import { announceChange, useResource } from '../../api/use-resource.js'
import { isMissing, OutsideTeam } from '../../app/team-scope.js'
import { interpolate } from '../../i18n/format.js'
import { haptic } from '../../phone/app-bridge.js'
import { useBarTitle } from '../../phone/bar-title.js'
import { ByAi } from '../../phone/by-ai.js'
import { ConfirmSheet } from '../../phone/confirm-sheet.js'
import { PhoneEmpty } from '../../phone/empty.js'
import { usePhoneNotice } from '../../phone/frame.js'
import { useGoBack } from '../../phone/go-back.js'
import { GrowingField } from '../../phone/growing-field.js'
import { PhoneLoading } from '../../phone/loading.js'
import { PhoneGroup, PhoneRow } from '../../phone/rows.js'
import { PhoneTrouble } from '../../phone/trouble.js'
import { followsHiring } from '../../session/session.js'
import { useSession } from '../../session/session-context.js'
import { messages as shellMessages } from '../../shell/messages.js'
import { PageHeader } from '../../shell/page-header.js'
import { Avatar } from '../../ui/avatar.js'
import { SearchIcon } from '../../ui/bar-icons.js'
import { Bone } from '../../ui/bone.js'
import { Button, ButtonLink } from '../../ui/button.js'
import { HoldNote } from '../../ui/hold.js'
import { StatusDot } from '../../ui/status-dot.js'
import { loadApplicationReferral } from '../referrals/api.js'
import { safeUrl } from '../referrals/application-referral.js'
import { referralMessages } from '../referrals/messages.js'
import { useReloadable } from '../time/use-reloadable.js'
import type { Application, ConversationHold } from './api/schemas.js'
import {
  applicationRoute,
  companyRoute,
  forwardOf,
  newestRead,
  openingRoute,
  type Part,
  partAt,
  partRoute,
  refusalOf,
  waitsInPeopleOps,
} from './application-model.js'
import { closureDot, closureFeedback, closureTitle, httpsOnly, sameOriginPath } from './application-page.js'
import { stageInSentence } from './format.js'
import { messages } from './messages.js'
import { firstName } from './opening-page.js'
import {
  AssessmentPart,
  canAsk,
  HistoryPart,
  Proofs,
  Reading,
  ReadingPart,
  RecordingPart,
  Requirements,
  Said,
  Signals,
  TalkPart,
  Watch,
} from './phone-application-parts.js'
import { openingsRoute } from './phone-openings.js'
import { useRecruiting } from './recruiting-context.js'
import './phone-application.css'

const text = messages.application
const t = text.phone
const shownMessages = 3
const reasonLength = { min: 3, max: 2000 }

type Viewer = { id: string; name: string }

function Hero({ application }: { application: Application }) {
  const { candidate, opening, steps, closure } = application
  const about = [candidate.headline, candidate.city].filter(Boolean).join(', ')
  const current = closure ? undefined : steps.find(({ status }) => status === 'current')
  return (
    <header className="mbr-hero cdt-hero">
      <Avatar name={candidate.name} size="lg" />
      <div>
        <h2>{candidate.name}</h2>
        <p>{opening.title}</p>
        {about ? <p>{about}</p> : null}
        {current ? (
          <p className="mbr-state">
            <StatusDot status="info" />
            {[current.name, current.detail].filter(Boolean).join(', ')}
          </p>
        ) : null}
      </div>
    </header>
  )
}

function Closed({ closure, name }: { closure: NonNullable<Application['closure']>; name: string }) {
  const feedback = closureFeedback({ ...closure, undoId: null })
  return (
    <section className="cdt-closed">
      <p className="cdt-closed-title">
        <StatusDot status={closureDot[closure.status]} />
        <b>{closureTitle(closure, name)}</b>
      </p>
      {closure.cause === 'stated' && closure.reason ? <p>{closure.reason}</p> : null}
      {feedback ? <p className="opn-when">{feedback}</p> : null}
    </section>
  )
}

function StageLead({ application }: { application: Application }) {
  const stage = application.stageDecision
  const read = newestRead(application)
  if (!stage || (!stage.insider && read?.stage === stage.stage && read.verdict)) return null
  const lead = (stage.insider ? messages.stageDecision.insiderLead : messages.stageDecision.lead)[
    stage.suggestion
  ]
  return (
    <p className="cdt-lead">
      {interpolate(lead, { stage: stageInSentence(stage.stage), reason: stage.reason })}
    </p>
  )
}

function Brief({ application }: { application: Application }) {
  const { brief, closure } = application
  if (!brief) return null
  return (
    <>
      <PhoneGroup id="cdt-brief" title={brief.context}>
        <div className="cdt-text">
          <ByAi>{t.brief}</ByAi>
          <p className="opn-told e-copyable">{brief.headline}</p>
        </div>
        {brief.facts.length > 0 ? (
          <dl className="phn-facts opn-facts cdt-facts">
            {brief.facts.map(({ label, value }) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
        ) : null}
      </PhoneGroup>
      {brief.questions.length > 0 && !closure ? (
        <PhoneGroup id="cdt-questions" title={text.questions}>
          <ol className="phn-rows cdt-questions">
            {brief.questions.map((question) => (
              <li key={question.text}>
                <PhoneRow whole title={question.text} detail={question.why} />
              </li>
            ))}
          </ol>
        </PhoneGroup>
      ) : null}
    </>
  )
}

function Steps({ steps }: { steps: Application['steps'] }) {
  return (
    <PhoneGroup id="cdt-steps" title={messages.mine.phone.stages}>
      <dl className="phn-facts opn-facts">
        {steps.map((step) => {
          const said = [
            step.status === 'done' ? null : text.stepStatus[step.status],
            step.result,
            step.detail,
          ]
            .filter(Boolean)
            .join(', ')
          return (
            <div key={step.stageId} aria-current={step.status === 'current' ? 'step' : undefined}>
              <dt>{step.name}</dt>
              <dd className={step.status === 'pending' ? 'cdt-quiet' : undefined}>
                {step.status === 'current' ? <StatusDot status="info" /> : null}
                {step.status === 'failed' ? <StatusDot status="risk" /> : null}
                {said || text.stepStatus.done}
              </dd>
            </div>
          )
        })}
      </dl>
    </PhoneGroup>
  )
}

function Form({ form }: { form: Application['form'] }) {
  const linkedin = httpsOnly(form.linkedinUrl)
  const resume = sameOriginPath(form.resumeUrl)
  const answers = [
    ...(form.heardFrom
      ? [{ question: text.form.heardFrom, answer: text.form.heardFromOptions[form.heardFrom] }]
      : []),
    ...(form.referredBy ? [{ question: text.form.referredBy, answer: form.referredBy }] : []),
    ...form.answers,
  ]
  if (!linkedin && !resume && answers.length === 0) return null
  return (
    <PhoneGroup id="cdt-form" title={text.form.title}>
      {linkedin || resume ? (
        <ul className="phn-rows with-icons">
          {resume ? (
            <li>
              <PhoneRow
                leading={<FilePdf weight="bold" aria-hidden="true" />}
                title={text.form.resume}
                href={resume}
              />
            </li>
          ) : null}
          {linkedin ? (
            <li>
              <PhoneRow
                leading={<LinkedinLogo weight="bold" aria-hidden="true" />}
                title={text.form.linkedin}
                href={linkedin}
              />
            </li>
          ) : null}
        </ul>
      ) : null}
      {answers.length > 0 ? (
        <dl className="cdt-answers">
          {answers.map(({ question, answer }) => (
            <div key={question}>
              <dt>{question}</dt>
              <dd className="e-copyable">{answer}</dd>
            </div>
          ))}
        </dl>
      ) : null}
    </PhoneGroup>
  )
}

function Referral({ applicationId }: { applicationId: string }) {
  const resource = useResource(
    useCallback((signal: AbortSignal) => loadApplicationReferral(applicationId, signal), [applicationId]),
  )
  const referral = resource.status === 'ready' ? resource.data : null
  if (!referral) return null
  const linkedin = referral.linkedinUrl ? safeUrl(referral.linkedinUrl) : null
  return (
    <PhoneGroup
      id="cdt-referral"
      title={interpolate(referralMessages.application.title, { name: referral.referrerName })}
    >
      {referral.note ? <p className="cdt-text cdt-answer e-copyable">{referral.note}</p> : null}
      {linkedin ? <PhoneRow title={referralMessages.application.linkedin} href={linkedin} /> : null}
    </PhoneGroup>
  )
}

function Talk({
  application,
  hold,
  page,
  now,
}: {
  application: Application
  hold: ConversationHold
  page: string
  now: Date
}) {
  const history = application.evidence.messages
  const asks = canAsk(application, hold)
  if (history.length === 0 && !asks) return null
  return (
    <PhoneGroup
      id="cdt-talk"
      title={interpolate(text.talk.thread, { name: firstName(application.candidate.name) })}
    >
      {history.length > 0 ? (
        <ol className="phn-thread cdt-thread is-short">
          <Said items={history.slice(-shownMessages)} candidate={application.candidate.name} now={now} />
        </ol>
      ) : null}
      <PhoneRow title={history.length > 0 ? t.openTalk : t.askAgent} to={partRoute(page, 'talk')} />
    </PhoneGroup>
  )
}

const staleStatus = [404, 409]
const isStale = (error: unknown) => error instanceof ApiError && staleStatus.includes(error.status)

function Decide({
  application,
  viewerId,
  onStale,
}: {
  application: Application
  viewerId: string
  onStale: () => void
}) {
  const { client } = useRecruiting()
  const notify = usePhoneNotice()
  const toOpening = useGoBack(openingRoute(application.opening.id))
  const [asking, setAsking] = useState<'forward' | 'refusal' | null>(null)
  const [reason, setReason] = useState('')
  const [attempt, setAttempt] = useState(0)
  const name = firstName(application.candidate.name)
  const forward = forwardOf(application, name, viewerId)
  const refusal = refusalOf(application, name)
  if (!forward && !refusal) return null
  const settle = async (send: () => Promise<void>, done: string) => {
    try {
      await send()
    } catch (error) {
      if (!isStale(error)) throw error
      haptic('wrong')
      setAsking(null)
      setAttempt((count) => count + 1)
      notify({ tone: 'warn', text: t.changed })
      onStale()
      return
    }
    haptic('done')
    notify({ tone: 'ok', text: done })
    announceChange()
    toOpening()
  }
  const open = (which: 'forward' | 'refusal') => {
    haptic('tap')
    setAsking(which)
  }
  const describe = () => messages.stageDecision.failed
  return (
    <div className="phn-send opn-foot cdt-foot">
      <HoldNote />
      {forward ? (
        <Button
          variant={forward.leads ? 'primary' : 'default'}
          aria-haspopup="dialog"
          onClick={() => open('forward')}
        >
          {forward.label}
        </Button>
      ) : null}
      {refusal ? (
        <Button
          variant={forward?.leads === false ? 'primary' : 'default'}
          aria-haspopup="dialog"
          onClick={() => open('refusal')}
        >
          {refusal.label}
        </Button>
      ) : null}
      {forward ? (
        <ConfirmSheet
          key={`forward:${attempt}`}
          open={asking === 'forward'}
          title={forward.ask}
          text={forward.doubt ?? undefined}
          action={forward.action}
          working={t.forward.working}
          back={t.back}
          describe={describe}
          onClose={() => setAsking(null)}
          onConfirm={() =>
            settle(
              () =>
                forward.decisionId
                  ? client.decide(forward.decisionId, 'advance')
                  : client.approveForOffer(application.id),
              forward.done,
            )
          }
        />
      ) : null}
      {refusal ? (
        <ConfirmSheet
          key={`refusal:${attempt}`}
          open={asking === 'refusal'}
          title={refusal.ask}
          action={refusal.label}
          working={t.reject.working}
          back={t.back}
          blocked={reason.trim().length < reasonLength.min}
          describe={describe}
          onClose={() => setAsking(null)}
          onConfirm={() =>
            settle(
              () => client.rejectWithFeedback(application.id, reason.trim()),
              interpolate(t.reject.done, { name }),
            )
          }
        >
          <GrowingField
            label={t.reject.reason}
            placeholder={t.reject.placeholder}
            note={t.reject.hint}
            value={reason}
            max={reasonLength.max}
            onChange={setReason}
          />
        </ConfirmSheet>
      ) : null}
    </div>
  )
}

export function PhoneApplication({
  application,
  hold,
  viewer,
  follows,
  now,
  onStale,
}: {
  application: Application
  hold: ConversationHold
  viewer: Viewer
  follows: boolean
  now: Date
  onStale: () => void
}) {
  const { opening, candidate, closure, evidence } = application
  const page = applicationRoute(opening.id, application.id)
  const inCompany = companyRoute(opening.id, application.id)
  const name = firstName(candidate.name)
  const read = newestRead(application)
  const waits = follows ? waitsInPeopleOps(application, name) : []
  const proofs = <Proofs application={application} page={page} base={openingsRoute} now={now} />
  const proven =
    evidence.calls.length + (evidence.coding?.length ?? 0) + (evidence.interviews?.length ?? 0) > 0 ||
    evidence.assessment !== null ||
    evidence.groupSession !== null
  return (
    <div className="phn-page">
      <Hero application={application} />
      {closure ? <Closed closure={closure} name={name} /> : null}
      {waits.length > 0 ? (
        <ul className="phn-rows">
          {waits.map((line) => (
            <li key={line}>
              <PhoneRow
                whole
                title={line}
                status="warn"
                detail={shellMessages.seeInPeopleOps}
                to={inCompany}
              />
            </li>
          ))}
        </ul>
      ) : null}
      <StageLead application={application} />
      {read ? (
        <>
          <Reading interview={read} application={application} viewerId={viewer.id} now={now} />
          <Requirements interview={read} page={page} />
          <Signals interview={read} page={page} />
          <Watch interview={read} page={page} />
        </>
      ) : null}
      {proven ? null : <p className="mbr-none cdt-none">{text.evidenceEmpty}</p>}
      {application.brief ? (
        <Brief application={application} />
      ) : closure || read ? null : (
        <p className="mbr-none cdt-none">{text.briefEmpty}</p>
      )}
      {proofs}
      <Steps steps={application.steps} />
      <Form form={application.form} />
      <Referral applicationId={application.id} />
      <Talk application={application} hold={hold} page={page} now={now} />
      <ul className="phn-rows cdt-more">
        {application.timeline.length > 0 ? (
          <li>
            <PhoneRow title={messages.journey.title} to={partRoute(page, 'history')} />
          </li>
        ) : null}
        {follows && waits.length === 0 ? (
          <li>
            <PhoneRow title={shellMessages.seeInPeopleOps} to={inCompany} />
          </li>
        ) : null}
      </ul>
      <Decide application={application} viewerId={viewer.id} onStale={onStale} />
    </div>
  )
}

const rowBones = ['62%', '48%', '56%'] as const

export function ApplicationBones() {
  return (
    <PhoneLoading label={t.loading}>
      <div className="phn-bones" aria-hidden="true">
        <div className="mbr-hero">
          <Bone className="mbr-bone-photo" />
          <div>
            <Bone width="148px" height={18} />
            <Bone width="188px" height={12} />
          </div>
        </div>
        <div className="phn-group-title">
          <Bone width="112px" height={16} />
        </div>
        <div className="cdt-text cdt-bones">
          <Bone width="58%" height={12} />
          <Bone width="100%" height={14} />
          <Bone width="94%" height={14} />
          <Bone width="72%" height={14} />
        </div>
        <div className="phn-group-title">
          <Bone width="92px" height={16} />
        </div>
        {rowBones.map((width) => (
          <div key={width} className="phn-row">
            <Bone width="24px" height={24} round />
            <span className="phn-row-text">
              <Bone width={width} height={15} />
              <Bone width="38%" height={11} />
            </span>
          </div>
        ))}
      </div>
    </PhoneLoading>
  )
}

function partTitle(application: Application, see: Part | null, interviewId: string | null): string {
  const name = firstName(application.candidate.name)
  if (see === 'talk') return interpolate(text.talk.thread, { name })
  if (see === 'history') return messages.journey.title
  if (see === 'assessment' && application.evidence.assessment) return application.evidence.assessment.name
  const interview = application.evidence.interviews?.find(({ id }) => id === interviewId)
  if (see === 'recording' && interview) return t.recording
  if (see === 'reading' && interview) return interview.stage
  return application.candidate.name
}

function Loaded({
  application,
  hold,
  reload,
}: {
  application: Application
  hold: ConversationHold
  reload: () => void
}) {
  const [params] = useSearchParams()
  const { client } = useRecruiting()
  const session = useSession()
  const now = new Date()
  const { see, interview: interviewId, at } = partAt(params)
  const interview = application.evidence.interviews?.find(({ id }) => id === interviewId)
  const viewer = { id: session.person.id, name: session.person.name }
  useBarTitle(partTitle(application, see, interviewId))
  const page = applicationRoute(application.opening.id, application.id)
  if (see === 'reading' && interview)
    return (
      <ReadingPart
        interview={interview}
        application={application}
        page={page}
        viewerId={viewer.id}
        now={now}
      />
    )
  if (see === 'recording' && interview)
    return <RecordingPart key={`${interview.id}:${at}`} interview={interview} at={at} now={now} />
  if (see === 'assessment' && application.evidence.assessment)
    return (
      <AssessmentPart
        assessment={application.evidence.assessment}
        name={firstName(application.candidate.name)}
      />
    )
  if (see === 'history') return <HistoryPart application={application} page={page} now={now} />
  if (see === 'talk')
    return (
      <div className="phn-page">
        <TalkPart
          application={application}
          hold={hold}
          viewer={viewer}
          now={now}
          onAsk={(request) => client.askAboutApplication(application.id, request)}
        />
      </div>
    )
  return (
    <PhoneApplication
      application={application}
      hold={hold}
      viewer={viewer}
      follows={followsHiring(session)}
      now={now}
      onStale={reload}
    />
  )
}

export function PhoneApplicationPage() {
  const { openingId = '', applicationId = '' } = useParams()
  const { client } = useRecruiting()
  const { resource, reload } = useReloadable(() => async () => {
    const [application, hold] = await Promise.all([
      client.getApplication(applicationId, 'team'),
      client.getConversationHold(openingId, applicationId),
    ])
    return { application, hold }
  })
  if (isMissing(resource))
    return (
      <OutsideTeam follows={followsHiring} to={companyRoute(openingId, applicationId)}>
        <PageHeader title={t.title} />
        <PhoneEmpty
          icon={SearchIcon}
          {...text.notFound}
          action={
            <ButtonLink to={openingId ? openingRoute(openingId) : openingsRoute}>
              {messages.opening.backToOpenings}
            </ButtonLink>
          }
        />
      </OutsideTeam>
    )
  return (
    <>
      <PageHeader title={t.title} />
      {resource.status === 'loading' ? <ApplicationBones /> : null}
      {resource.status === 'error' ? (
        <PhoneTrouble {...t.failure} onRetry={() => resource.retry?.()} />
      ) : null}
      {resource.status === 'ready' ? <Loaded {...resource.data} reload={reload} /> : null}
    </>
  )
}
