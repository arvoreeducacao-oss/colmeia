import { DotsThree, type Icon, Plus, X } from '@phosphor-icons/react'
import { type ReactNode, useId, useState } from 'react'
import { useParams } from 'react-router'
import { formatCalendarDate, interpolate, plural } from '../../i18n/format.js'
import { haptic } from '../../phone/app-bridge.js'
import { BarSlot } from '../../phone/bar-slot.js'
import { useBarTitle } from '../../phone/bar-title.js'
import { PhoneEmpty } from '../../phone/empty.js'
import { usePhoneNotice } from '../../phone/frame.js'
import { GrowingField } from '../../phone/growing-field.js'
import { HelpSheet } from '../../phone/help-sheet.js'
import { PhoneLoading } from '../../phone/loading.js'
import { PhoneGroup } from '../../phone/rows.js'
import { PhoneTrouble } from '../../phone/trouble.js'
import { Avatar } from '../../ui/avatar.js'
import { SearchIcon } from '../../ui/bar-icons.js'
import { Bone } from '../../ui/bone.js'
import { Button, ButtonLink } from '../../ui/button.js'
import { Dialog } from '../../ui/dialog.js'
import { HoldNote } from '../../ui/hold.js'
import { ArrowCounterClockwiseIcon, CheckCircleIcon, ClockIcon, LockKeyIcon } from '../../ui/icons.js'
import { StatusDot } from '../../ui/status-dot.js'
import { PeopleList } from '../feedback/phone-feedback-start.js'
import { useReloadable } from '../time/use-reloadable.js'
import { loadReport, MAX_REPLY_LENGTH, type PersonBrief, type ReportDetail } from './api.js'
import { inboxRoute } from './listening-routes.js'
import { listeningMessages } from './messages.js'
import { PhoneVault } from './phone-vault.js'
import {
  detailSituation,
  groupOpenings,
  type NextStatus,
  replyHint,
  reporterLabel,
  situationHintOf,
  useInvolved,
  useOpened,
  useReply,
  useReporterName,
  useSituation,
} from './report-forms.js'
import type { Opened } from './report-open.js'
import { Said } from './said.js'
import { LeaveGuard, useLeaveGuard } from './tell-guard.js'
import { useVaultData } from './use-vault.js'
import { useVaultSession, type VaultSession } from './vault-session.js'
import { errorStatus, relativeDay, situationDot } from './view.js'
import './tell.css'

const text = listeningMessages.report
const t = listeningMessages.involved
const own = listeningMessages.phone

const nobodyNear: ReadonlySet<string> = new Set()

function Now({ report, reporterName }: { report: ReportDetail; reporterName: string | null }) {
  const situation = detailSituation(report)
  return (
    <div className="lst-now">
      <p>
        <StatusDot status={situationDot[situation]} />
        <span>
          <b>{listeningMessages.inbox.situation[situation]}</b>
          {interpolate(own.arrived, {
            via: own.via[report.channel],
            date: formatCalendarDate(report.receivedOn),
          })}
        </span>
      </p>
      <p>{`${reporterLabel(report, reporterName)}. ${situationHintOf(report)}`}</p>
    </div>
  )
}

function Talk({ report, opened }: { report: ReportDetail; opened: Opened }) {
  return (
    <PhoneGroup id="lst-talk" title={text.conversationTitle}>
      <ol className="rpt-talk">
        <Said
          mine={false}
          by={`${text.reporterAuthor}, ${formatCalendarDate(report.receivedOn)}`}
          piece={opened.content}
        />
        {report.messages.map((message) => {
          const piece = opened.messages[message.id]
          const ours = message.author === 'recipient'
          const name = ours ? (message.person?.name ?? text.unknownPerson) : text.reporterAuthor
          return piece ? (
            <Said key={message.id} mine={ours} by={`${name}, ${relativeDay(message.at)}`} piece={piece} />
          ) : null
        })}
      </ol>
    </PhoneGroup>
  )
}

function PersonRow({ id, name, children }: { id?: string; name: string; children?: ReactNode }) {
  return (
    <>
      <Avatar name={name} personId={id} />
      <span className="phn-row-text is-whole">
        <span className="phn-row-title">{name}</span>
        {children ? <span className="phn-row-detail">{children}</span> : null}
      </span>
    </>
  )
}

function Involved({ reportId, initial }: { reportId: string; initial: readonly PersonBrief[] }) {
  const { involved, choices, problem, add, remove } = useInvolved(reportId, initial)
  const [choosing, setChoosing] = useState(false)
  const notify = usePhoneNotice()
  const take = async (person: PersonBrief) => {
    haptic('tap')
    if (!(await remove(person.id))) return
    notify({
      text: interpolate(own.removed, { name: person.name }),
      tone: 'ok',
      action: { label: own.undo, run: () => void add(person.id) },
    })
  }
  return (
    <PhoneGroup id="lst-involved" title={t.title} aside={<HelpSheet label={t.title} text={t.help} />}>
      {involved.length === 0 ? (
        <p className="lst-none">{t.none}</p>
      ) : (
        <ul className="phn-rows with-photos" aria-label={t.list}>
          {involved.map((person) => (
            <li key={person.id}>
              <div className="phn-row">
                <PersonRow id={person.id} name={person.name} />
                <button
                  type="button"
                  className="lst-take"
                  aria-label={interpolate(t.remove, { name: person.name })}
                  onClick={() => void take(person)}
                >
                  <X weight="bold" aria-hidden="true" />
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
      {problem ? (
        <p className="e-field-error lst-none" role="alert">
          {problem}
        </p>
      ) : null}
      <button
        type="button"
        className="phn-row phn-row-more"
        aria-haspopup="dialog"
        onClick={() => {
          haptic('tap')
          setChoosing(true)
        }}
      >
        <Plus weight="bold" aria-hidden="true" />
        {t.addLabel}
      </button>
      <Dialog open={choosing} onClose={() => setChoosing(false)} title={t.addLabel} className="fk-sheet">
        <PeopleList
          people={choices}
          nearIds={nobodyNear}
          chosenId={null}
          onPick={(person) => {
            haptic('pick')
            setChoosing(false)
            void add(person.id)
          }}
        />
      </Dialog>
    </PhoneGroup>
  )
}

function Openings({ report }: { report: ReportDetail }) {
  const { readers, refused, searches } = groupOpenings(report.openings)
  return (
    <PhoneGroup
      id="lst-openings"
      title={text.openingsTitle}
      aside={<HelpSheet label={text.openingsTitle} text={text.openingsHelp} />}
    >
      {readers.length + refused.length + searches.length === 0 ? (
        <p className="lst-none">{text.noOpenings}</p>
      ) : null}
      <ul className="phn-rows with-photos">
        {refused.map(({ person, at }) => (
          <li key={`${person?.id ?? 'unknown'}-${at}`}>
            <div className="phn-row">
              <PersonRow id={person?.id} name={person?.name ?? text.unknownPerson}>
                <StatusDot status="risk" />
                <span>{`${text.refused}, ${relativeDay(at)}`}</span>
              </PersonRow>
            </div>
          </li>
        ))}
        {searches.map(({ key, who, about, at }) => (
          <li key={key}>
            <div className="phn-row">
              <PersonRow name={who}>
                <span>{`${interpolate(own.searched, { about })}, ${relativeDay(at)}`}</span>
              </PersonRow>
            </div>
          </li>
        ))}
        {readers.map(({ key, name, times, lastAt }) => (
          <li key={key}>
            <div className="phn-row">
              <PersonRow id={key} name={name}>
                <span>
                  {`${plural(times, text.times)}, ${interpolate(text.lastTime, { when: relativeDay(lastAt) })}`}
                </span>
              </PersonRow>
            </div>
          </li>
        ))}
      </ul>
    </PhoneGroup>
  )
}

const actionsOf = (report: ReportDetail): { to: NextStatus; label: string; icon: Icon }[] => {
  if (report.status === 'closed')
    return [{ to: 'in_review', label: text.actions.reopen, icon: ArrowCounterClockwiseIcon }]
  return [
    ...(report.status === 'received'
      ? [{ to: 'in_review' as const, label: text.actions.review, icon: ClockIcon }]
      : []),
    { to: 'closed', label: text.actions.close, icon: CheckCircleIcon },
  ]
}

export function SituationActions({
  report,
  busy,
  failed,
  onChange,
}: {
  report: ReportDetail
  busy: boolean
  failed: boolean
  onChange: (status: NextStatus) => void
}) {
  return (
    <div className="lst-actions">
      {actionsOf(report).map(({ to, label, icon: IconComponent }) => (
        <button key={to} type="button" className="phn-menu-row" disabled={busy} onClick={() => onChange(to)}>
          <IconComponent weight="bold" aria-hidden="true" />
          <span className="phn-cut">{label}</span>
        </button>
      ))}
      {failed ? (
        <p className="e-field-error lst-none" role="alert">
          {text.actions.failed}
        </p>
      ) : null}
    </div>
  )
}

function ReportMenu({ report, onSaved }: { report: ReportDetail; onSaved: (report: ReportDetail) => void }) {
  const [open, setOpen] = useState(false)
  const notify = usePhoneNotice()
  const { busy, failed, change } = useSituation(report.id, onSaved)
  const pick = async (status: NextStatus) => {
    if (!(await change(status))) return haptic('wrong')
    haptic('done')
    setOpen(false)
    notify({ text: own.changed[status], tone: 'ok' })
  }
  return (
    <>
      <BarSlot>
        <button
          type="button"
          className="phn-glass"
          aria-label={own.more}
          aria-haspopup="dialog"
          onClick={() => {
            haptic('tap')
            setOpen(true)
          }}
        >
          <DotsThree weight="bold" aria-hidden="true" />
        </button>
      </BarSlot>
      <Dialog open={open} onClose={() => setOpen(false)} title={report.protocol}>
        <SituationActions
          report={report}
          busy={busy}
          failed={failed}
          onChange={(status) => void pick(status)}
        />
      </Dialog>
    </>
  )
}

export function ReportView({
  report,
  opened,
  session = null,
  reporterName = null,
  draft,
  onDraft,
  onSaved,
  onStale,
}: {
  report: ReportDetail
  opened: Opened
  session?: VaultSession | null
  reporterName?: string | null
  draft: string
  onDraft: (draft: string) => void
  onSaved: (report: ReportDetail) => void
  onStale?: () => void
}) {
  const formId = useId()
  const notify = usePhoneNotice()
  const { send, busy, problem, locked, typed } = useReply({
    report,
    session,
    reporterId: opened.reporterId,
    onStale,
    onSent: (saved) => {
      onSaved(saved)
      onDraft('')
      haptic('done')
      notify({ text: own.sent, tone: 'ok' })
    },
  })
  return (
    <div className="phn-page lst-report">
      <Now report={report} reporterName={reporterName} />
      <Talk report={report} opened={opened} />
      <form
        id={formId}
        className="phn-form"
        noValidate
        onSubmit={(event) => {
          event.preventDefault()
          void send(draft)
        }}
      >
        <GrowingField
          label={text.reply.label}
          value={draft}
          max={MAX_REPLY_LENGTH}
          placeholder={own.write}
          note={<p className="phn-form-note">{replyHint(report)}</p>}
          onChange={(value) => {
            onDraft(value)
            typed()
          }}
        />
      </form>
      <Involved key={report.id} reportId={report.id} initial={report.involved} />
      <Openings report={report} />
      <div className="phn-send">
        {problem ? (
          <p className="e-field-error" role="alert">
            {problem}
          </p>
        ) : null}
        <HoldNote />
        <Button
          type="submit"
          form={formId}
          variant="primary"
          sends
          disabled={busy || locked || draft.trim() === ''}
        >
          {busy ? text.reply.sending : text.reply.send}
        </Button>
      </div>
    </div>
  )
}

function ReportBones() {
  return (
    <PhoneLoading label={text.loading}>
      <div className="phn-bones" aria-hidden="true">
        <div className="lst-now">
          <Bone width="248px" height={14} />
          <Bone width="196px" height={12} />
        </div>
        <span className="phn-group-title">
          <Bone width="204px" height={14} />
        </span>
        <div className="rpt-talk">
          <Bone width="300px" height={92} />
          <Bone width="140px" height={12} />
        </div>
        <div className="phn-form">
          <Bone width="176px" height={14} />
          <Bone width="100%" height={104} />
        </div>
      </div>
    </PhoneLoading>
  )
}

function Report({
  reportId,
  draft,
  onDraft,
}: {
  reportId: string
  draft: string
  onDraft: (draft: string) => void
}) {
  const session = useVaultSession()
  const { resource, reload } = useReloadable(() => loadReport(reportId))
  const [saved, setSaved] = useState<ReportDetail | null>(null)
  const report = saved ?? (resource.status === 'ready' ? resource.data : null)
  const opened = useOpened(report, session)
  const reporterName = useReporterName(opened?.reporterId ?? null)
  useBarTitle(report?.protocol ?? null)
  if (!report && resource.status === 'error') {
    const status = errorStatus(resource.error)
    if (status === 403) return <PhoneEmpty icon={LockKeyIcon} {...text.forbidden} />
    if (status !== 404) return <PhoneTrouble {...text.failure} onRetry={reload} />
    return (
      <PhoneEmpty
        icon={SearchIcon}
        {...text.notFound}
        action={
          <ButtonLink to={inboxRoute} replace>
            {text.back}
          </ButtonLink>
        }
      />
    )
  }
  if (!report || !opened) return <ReportBones />
  return (
    <>
      <ReportMenu report={report} onSaved={setSaved} />
      <ReportView
        report={report}
        opened={opened}
        session={session}
        reporterName={reporterName}
        draft={draft}
        onDraft={onDraft}
        onSaved={setSaved}
        onStale={() => {
          setSaved(null)
          reload()
        }}
      />
    </>
  )
}

function ReportScreen({ reportId }: { reportId: string }) {
  const vault = useVaultData()
  const [draft, setDraft] = useState('')
  const { blocker } = useLeaveGuard(draft.trim() !== '')
  return (
    <>
      <PhoneVault vault={vault}>
        <Report reportId={reportId} draft={draft} onDraft={setDraft} />
      </PhoneVault>
      <LeaveGuard blocker={blocker} {...own.leave} />
    </>
  )
}

export function PhoneReportPage() {
  const { reportId = '' } = useParams()
  return <ReportScreen key={reportId} reportId={reportId} />
}
