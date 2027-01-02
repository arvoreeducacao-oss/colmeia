import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { type Resource, useResource } from '../../api/use-resource.js'
import { formatCalendarDate, plural } from '../../i18n/format.js'
import { usePhone } from '../../phone/use-phone.js'
import { useSession } from '../../session/session-context.js'
import { PageHeader } from '../../shell/page-header.js'
import { SearchIcon } from '../../ui/bar-icons.js'
import { ButtonLink } from '../../ui/button.js'
import { EmptyState } from '../../ui/empty-state.js'
import { FilterTabs } from '../../ui/filter-tabs.js'
import { HelpTip } from '../../ui/help-tip.js'
import { EarIcon, LockKeyIcon } from '../../ui/icons.js'
import { ModelHead } from '../../ui/model-head.js'
import { ResourceView } from '../../ui/resource-view.js'
import { StatusDot } from '../../ui/status-dot.js'
import { loadReports, type ReportSummary } from './api.js'
import type { Recovery } from './e2e-api.js'
import { recoveryRoute, recoverySetupRoute } from './listening-routes.js'
import { listeningMessages } from './messages.js'
import { PhoneInboxPage } from './phone-inbox.js'
import { useVaultData } from './use-vault.js'
import { holderWorkOf } from './vault-forms.js'
import { useVaultSession } from './vault-session.js'
import { UnlockedBar, VaultGate } from './vault-ui.js'
import {
  countByFilter,
  daysSince,
  errorStatus,
  filterReports,
  type ListFilter,
  needsAnswer,
  relativeDay,
  situationDot,
  situationOf,
  sortReports,
  waitingSince,
} from './view.js'

const text = listeningMessages.inbox
const vault = listeningMessages.vault

function SituationCell({ report, now }: { report: ReportSummary; now: Date }) {
  const situation = situationOf(report)
  return (
    <span className="ls-situation">
      <StatusDot status={situationDot[situation]} />
      <span>
        <b>{text.situation[situation]}</b>
        {needsAnswer(report) ? (
          <small>{plural(daysSince(waitingSince(report), now), text.waitingFor)}</small>
        ) : null}
      </span>
    </span>
  )
}

function LastMessageCell({ report, now }: { report: ReportSummary; now: Date }) {
  if (!report.lastMessageAt || !report.lastMessageFrom)
    return <span className="e-muted">{text.noMessages}</span>
  return (
    <span className="ls-last">
      <span>
        {relativeDay(report.lastMessageAt, now)} · {text.lastFrom[report.lastMessageFrom]}
      </span>
      <small>{plural(report.messages, text.messageCount)}</small>
    </span>
  )
}

export function ReportsTable({
  reports,
  filter,
  query,
  now = new Date(),
  locked = false,
}: {
  reports: readonly ReportSummary[]
  filter: ListFilter
  query: string
  now?: Date
  locked?: boolean
}) {
  const rows = sortReports(filterReports(reports, filter, query))
  if (rows.length === 0) {
    const empty = query.trim() ? text.empty.search : text.empty[filter]
    return <EmptyState icon={EarIcon} title={empty.title} text={empty.text} />
  }
  return (
    <div className="ls-table-wrap">
      <table className={locked ? 'e-tbl ls-table ls-table-locked' : 'e-tbl ls-table'}>
        <caption className="e-visually-hidden">{text.caption}</caption>
        <thead>
          <tr>
            <th scope="col">{text.columns.protocol}</th>
            <th scope="col">{text.columns.situation}</th>
            {locked ? null : <th scope="col">{text.columns.reporter}</th>}
            <th scope="col">{text.columns.channel}</th>
            <th scope="col">{text.columns.received}</th>
            {locked ? null : <th scope="col">{text.columns.last}</th>}
          </tr>
        </thead>
        <tbody>
          {rows.map((report) => (
            <tr key={report.id}>
              <td>
                <Link className="ls-row-link" to={`/listening/reports/${encodeURIComponent(report.id)}`}>
                  {report.protocol}
                </Link>
              </td>
              <td>
                <SituationCell report={report} now={now} />
              </td>
              {locked ? null : (
                <td>{report.identified ? text.reporter.identified : text.reporter.anonymous}</td>
              )}
              <td>{text.channel[report.channel]}</td>
              <td className="e-num">
                <span className="ls-cell-label">{text.receivedLabel} </span>
                {formatCalendarDate(report.receivedOn)}
              </td>
              {locked ? null : (
                <td>
                  <LastMessageCell report={report} now={now} />
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

const forbidden = (resource: Resource<unknown>) =>
  resource.status === 'error' && errorStatus(resource.error) === 403

export function HolderNotice({ recovery }: { recovery: Recovery | null }) {
  const work = holderWorkOf(recovery)
  if (!work) return null
  return (
    <section className="e-card vt-holder" aria-label={vault.holderNotice.open}>
      <p>{work.text}</p>
      <ButtonLink
        variant={work.waits ? 'primary' : 'default'}
        size="sm"
        to={work.waits ? recoveryRoute : recoverySetupRoute}
      >
        {work.action}
      </ButtonLink>
    </section>
  )
}

function VaultSection() {
  const { resource, reload } = useVaultData()
  const session = useVaultSession()
  const { person } = useSession()
  if (session)
    return (
      <>
        <UnlockedBar session={session} />
        {resource.status === 'ready' ? <HolderNotice recovery={resource.data.recovery} /> : null}
      </>
    )
  return (
    <ResourceView resource={resource} loading={vault.loading} shape="form" rows={2} error={vault.failure}>
      {(data) => (
        <>
          <HolderNotice recovery={data.recovery} />
          {data.status ? (
            <VaultGate
              status={data.status}
              holder={data.recovery?.holder ?? null}
              recoveryReady={Boolean(data.recovery?.key)}
              person={{ id: person.id, name: person.name }}
              onChanged={reload}
            />
          ) : null}
        </>
      )}
    </ResourceView>
  )
}

function VaultHolderOnly() {
  const { resource } = useVaultData()
  if (resource.status !== 'ready') return null
  return <HolderNotice recovery={resource.data.recovery} />
}

export function InboxPage() {
  return usePhone() ? <PhoneInboxPage /> : <DeskInboxPage />
}

function DeskInboxPage() {
  const session = useVaultSession()
  const resource = useResource(loadReports)
  const [filter, setFilter] = useState<ListFilter>('open')
  const [query, setQuery] = useState('')
  const reports = resource.status === 'ready' ? resource.data : null
  const counts = useMemo(() => (reports ? countByFilter(reports) : null), [reports])
  const waiting = reports ? reports.filter(needsAnswer).length : null
  return (
    <>
      <PageHeader
        title={text.title}
        meta={waiting === null ? undefined : <HelpTip label={text.title} text={text.help} side="below" />}
        actions={
          forbidden(resource) ? undefined : (
            <label className="ls-search">
              <SearchIcon aria-hidden="true" />
              <span className="e-visually-hidden">{text.search}</span>
              <input
                type="search"
                placeholder={text.search}
                value={query}
                autoComplete="off"
                spellCheck={false}
                onChange={(event) => setQuery(event.target.value)}
              />
            </label>
          )
        }
      />
      <div className="e-body ls-body">
        {forbidden(resource) ? (
          <>
            <VaultHolderOnly />
            <EmptyState icon={LockKeyIcon} title={text.forbidden.title} text={text.forbidden.text} />
          </>
        ) : (
          <>
            <ModelHead
              title={text.title}
              pending={resource.status === 'loading'}
              summary={waiting === null ? undefined : plural(waiting, text.waiting)}
            />
            <VaultSection />
            <FilterTabs
              label={text.filter.label}
              tabs={[
                { id: 'open', label: text.filter.open, count: counts?.open },
                { id: 'closed', label: text.filter.closed, count: counts?.closed },
                { id: 'all', label: text.filter.all, count: counts?.all },
              ]}
              value={filter}
              onChange={setFilter}
              countsLoading={resource.status === 'loading'}
            />
            <ResourceView resource={resource} loading={text.loading} shape="table" error={text.failure}>
              {(data) => <ReportsTable reports={data} filter={filter} query={query} locked={!session} />}
            </ResourceView>
          </>
        )}
      </div>
    </>
  )
}
