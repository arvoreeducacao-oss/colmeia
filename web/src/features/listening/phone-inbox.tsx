import { useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { formatCalendarDate, plural } from '../../i18n/format.js'
import { haptic } from '../../phone/app-bridge.js'
import { BarSlot } from '../../phone/bar-slot.js'
import { PhoneEmpty } from '../../phone/empty.js'
import { LineField } from '../../phone/line-field.js'
import { PhoneLoading } from '../../phone/loading.js'
import { PhoneRow } from '../../phone/rows.js'
import { PhoneTrouble } from '../../phone/trouble.js'
import { SearchIcon } from '../../ui/bar-icons.js'
import { Bone } from '../../ui/bone.js'
import { Button } from '../../ui/button.js'
import { Dialog } from '../../ui/dialog.js'
import { EarIcon, LockKeyIcon } from '../../ui/icons.js'
import { RadioGroup } from '../../ui/radio-group.js'
import { useReloadable } from '../time/use-reloadable.js'
import { loadReports, type ReportSummary } from './api.js'
import type { Recovery } from './e2e-api.js'
import { recoverOpening, reportRoute } from './listening-routes.js'
import { listeningMessages } from './messages.js'
import { HolderLink, PhoneVault } from './phone-vault.js'
import { useVaultData } from './use-vault.js'
import { lockSession, useVaultSession } from './vault-session.js'
import {
  compactProtocol,
  daysSince,
  errorStatus,
  filterReports,
  type ListFilter,
  needsAnswer,
  situationDot,
  situationOf,
  sortReports,
  waitingSince,
} from './view.js'

const text = listeningMessages.inbox
const own = listeningMessages.phone

const filters: readonly ListFilter[] = ['open', 'closed', 'all']
const filterOf = (value: string | null): ListFilter => filters.find((filter) => filter === value) ?? 'open'

export function rowDetail(report: ReportSummary, now?: Date): string {
  const waits = needsAnswer(report) ? ` ${plural(daysSince(waitingSince(report), now), text.waitingFor)}` : ''
  return `${text.situation[situationOf(report)]}${waits}, ${own.via[report.channel]}`
}

function ReportRows({ reports, now }: { reports: readonly ReportSummary[]; now?: Date }) {
  return (
    <ul className="phn-rows" aria-label={text.caption}>
      {reports.map((report) => (
        <li key={report.id}>
          <PhoneRow
            to={reportRoute(report.id)}
            whole
            title={report.protocol}
            status={situationDot[situationOf(report)]}
            detail={rowDetail(report, now)}
            aside={
              <span className="lst-when">
                <span className="e-visually-hidden">{text.receivedLabel} </span>
                {formatCalendarDate(report.receivedOn)}
              </span>
            }
          />
        </li>
      ))}
    </ul>
  )
}

function FindReport({ reports }: { reports: readonly ReportSummary[] }) {
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const [typed, setTyped] = useState('')
  const [problem, setProblem] = useState<string | undefined>()
  const find = () => {
    const found = filterReports(reports, 'all', typed)
    const [only] = found
    if (only && found.length === 1) {
      setOpen(false)
      navigate(reportRoute(only.id))
      return
    }
    haptic('wrong')
    setProblem(only ? own.find.many : own.find.none)
  }
  return (
    <>
      <BarSlot>
        <button
          type="button"
          className="phn-glass"
          aria-label={own.find.title}
          aria-haspopup="dialog"
          onClick={() => {
            haptic('tap')
            setTyped('')
            setProblem(undefined)
            setOpen(true)
          }}
        >
          <SearchIcon weight="bold" aria-hidden="true" />
        </button>
      </BarSlot>
      <Dialog open={open} onClose={() => setOpen(false)} title={own.find.title}>
        <form
          className="lst-find"
          noValidate
          onSubmit={(event) => {
            event.preventDefault()
            find()
          }}
        >
          <LineField
            label={listeningMessages.report.details.protocol}
            autoCapitalize="characters"
            value={typed}
            error={problem}
            onChange={(value) => {
              setTyped(value.toUpperCase())
              setProblem(undefined)
            }}
          />
          <div className="phn-sheet-actions">
            <Button type="submit" variant="primary" disabled={compactProtocol(typed) === ''}>
              {own.find.open}
            </Button>
          </div>
        </form>
      </Dialog>
    </>
  )
}

export function ReportsView({
  reports,
  filter,
  now,
  onFilter,
}: {
  reports: readonly ReportSummary[]
  filter: ListFilter
  now?: Date
  onFilter: (filter: ListFilter) => void
}) {
  const shown = sortReports(filterReports(reports, filter, ''))
  return (
    <>
      {reports.length > 0 ? (
        <p className="phn-summary">{plural(reports.filter(needsAnswer).length, text.waiting)}</p>
      ) : null}
      <div className="lst-filter">
        <RadioGroup
          label={text.filter.label}
          hideLabel
          look="plain"
          className="phn-seg is-wide"
          options={filters.map((value) => ({ value, label: text.filter[value] }))}
          value={filter}
          onChange={(next) => {
            haptic('pick')
            onFilter(next)
          }}
        />
      </div>
      {shown.length > 0 ? (
        <ReportRows reports={shown} now={now} />
      ) : (
        <PhoneEmpty icon={EarIcon} {...text.empty[filter]} />
      )}
    </>
  )
}

const boneRows = ['a', 'b', 'c', 'd']

function ListBones() {
  return (
    <PhoneLoading label={text.loading}>
      <div className="phn-bones" aria-hidden="true">
        <div className="phn-summary">
          <Bone width="212px" height={14} />
        </div>
        <div className="lst-filter">
          <Bone width="100%" height={42} />
        </div>
        {boneRows.map((row) => (
          <div key={row} className="phn-row">
            <span className="phn-row-text">
              <Bone width="104px" height={14} />
              <Bone width="188px" height={11} />
            </span>
            <Bone width="58px" height={12} />
          </div>
        ))}
      </div>
    </PhoneLoading>
  )
}

function LockNow() {
  if (!useVaultSession()) return null
  return (
    <div className="lst-lock">
      <Button
        onClick={() => {
          haptic('tap')
          lockSession()
        }}
      >
        <LockKeyIcon weight="bold" aria-hidden="true" />
        {listeningMessages.vault.bar.lockNow}
      </Button>
      <p className="phn-form-note">{own.unlocked}</p>
    </div>
  )
}

function Reports({ recovery }: { recovery: Recovery | null }) {
  const { resource, reload } = useReloadable(() => loadReports)
  const [params, setParams] = useSearchParams()
  if (resource.status === 'loading') return <ListBones />
  if (resource.status === 'error') {
    if (errorStatus(resource.error) !== 403) return <PhoneTrouble {...text.failure} onRetry={reload} />
    return (
      <div className="lst-stack">
        <HolderLink recovery={recovery} />
        <PhoneEmpty icon={LockKeyIcon} {...text.forbidden} />
      </div>
    )
  }
  return (
    <div className="lst-stack">
      <HolderLink recovery={recovery} />
      <ReportsView
        reports={resource.data}
        filter={filterOf(params.get('show'))}
        onFilter={(next) => setParams(next === 'open' ? {} : { show: next }, { replace: true })}
      />
      {resource.data.length > 0 ? <FindReport reports={resource.data} /> : null}
      <LockNow />
    </div>
  )
}

export function PhoneInboxPage() {
  const vault = useVaultData()
  const [params] = useSearchParams()
  const { resource } = vault
  return (
    <PhoneVault vault={vault} recovering={params.has(recoverOpening)}>
      <Reports recovery={resource.status === 'ready' ? resource.data.recovery : null} />
    </PhoneVault>
  )
}
