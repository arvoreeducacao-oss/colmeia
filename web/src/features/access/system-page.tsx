import { CaretRight } from '@phosphor-icons/react'
import { useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router'
import { interpolate } from '../../i18n/format.js'
import { pageTitle } from '../../shell/page-header.js'
import { Button, ButtonLink } from '../../ui/button.js'
import { EmptyState } from '../../ui/empty-state.js'
import { FilterTabs } from '../../ui/filter-tabs.js'
import { PlugIcon } from '../../ui/icons.js'
import { ListEmpty } from '../../ui/list-empty.js'
import { useListSearch } from '../../ui/list-link.js'
import { ModelHead } from '../../ui/model-head.js'
import { ResourceView } from '../../ui/resource-view.js'
import { SearchField } from '../../ui/search-field.js'
import { Select } from '../../ui/select.js'
import { type AccessBoard, linkAccount, teamOwner } from './api.js'
import { systemsPath } from './decision.js'
import { messages } from './messages.js'
import { ReadNote } from './systems-page.js'
import {
  type AccountOwner,
  type AccountsTab,
  filterAccounts,
  hasProblem,
  holderCounts,
  type KindFilter,
  kindCounts,
  type OwnerOption,
  ownerOptions,
  type SystemAccount,
  type SystemRow,
  systemAccounts,
  systemRows,
} from './systems-view.js'
import { type ReadState, useBoardReading } from './use-board-reading.js'

const t = messages.systemsPage

const pageSize = 50

export function ownerLine(link: AccountOwner): string {
  const date = new Date(link.at).toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  })
  const { by, on, teamBy, teamOn } = t.accounts.owner
  const [signed, unsigned] = link.personId === null ? [teamBy, teamOn] : [by, on]
  return link.by
    ? interpolate(signed, { account: link.label, by: link.by, date })
    : interpolate(unsigned, { account: link.label, date })
}

type OwnerChange = { accountId: string; account: string; owner: OwnerOption | null }

function useAccountOwners(systemId: string, onChanged: () => void) {
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const [done, setDone] = useState<OwnerChange | null>(null)
  const save = async (change: OwnerChange) => {
    setBusy(true)
    setFailed(false)
    setDone(null)
    try {
      await linkAccount(systemId, change.accountId, change.owner?.value ?? null)
      setDone(change)
    } catch {
      setFailed(true)
    } finally {
      setBusy(false)
      onChanged()
    }
  }
  return { busy, failed, done, save: (change: OwnerChange) => void save(change) }
}

type AccountOwners = ReturnType<typeof useAccountOwners>

function UndoOwner({ owners, accountId, account }: { owners: AccountOwners } & Omit<OwnerChange, 'owner'>) {
  const o = t.accounts.owner
  return (
    <Button
      size="sm"
      variant="tertiary"
      disabled={owners.busy}
      aria-label={interpolate(o.undoNamed, { account })}
      onClick={() => owners.save({ accountId, account, owner: null })}
    >
      {o.undo}
    </Button>
  )
}

function OwnerResult({ owners }: { owners: AccountOwners }) {
  const o = t.accounts.owner
  const { done, failed } = owners
  if (failed)
    return (
      <p className="ac-error" role="alert">
        {o.failed}
      </p>
    )
  if (!done) return null
  const { owner } = done
  const said = owner === null ? o.undone : owner.value === teamOwner ? o.linkedTeam : o.linked
  return (
    <p className="ac-sys-owner-result" role="status">
      <span>{interpolate(said, { account: done.account, person: owner?.name ?? '' })}</span>
      {owner ? <UndoOwner owners={owners} accountId={done.accountId} account={done.account} /> : null}
    </p>
  )
}

function AccountRow({
  account,
  options,
  owners,
}: {
  account: SystemAccount
  options: OwnerOption[]
  owners: AccountOwners
}) {
  const d = t.accounts
  const { accountId } = account
  const called = account.detail ?? account.title
  return (
    <li className="ac-sys-account">
      <span className="ac-sys-account-title">{account.title}</span>
      {account.detail ? <span className="ac-sys-account-detail">{account.detail}</span> : null}
      {account.kind ? <span className="ac-sys-account-kind">{d.kind[account.kind]}</span> : null}
      {accountId ? (
        <Select
          className="ac-sys-account-owner"
          size="sm"
          searchable
          aria-label={interpolate(d.owner.label, { account: called })}
          placeholder={d.owner.placeholder}
          value={null}
          disabled={owners.busy}
          options={options}
          onChange={(value) => {
            const owner = options.find((option) => option.value === value)
            if (owner) owners.save({ accountId, account: called, owner })
          }}
        />
      ) : null}
      {account.links.map((link) => (
        <span key={link.accountId} className="ac-sys-account-link">
          <span>{ownerLine(link)}</span>
          <UndoOwner owners={owners} accountId={link.accountId} account={link.label} />
        </span>
      ))}
    </li>
  )
}

export function SystemAccounts({
  board,
  row,
  onChanged,
}: {
  board: AccessBoard
  row: SystemRow
  onChanged: () => void
}) {
  const d = t.accounts
  const accounts = useMemo(() => systemAccounts(board, row.id), [board, row.id])
  const [chosen, setTab] = useState<AccountsTab>(row.withoutPerson > 0 ? 'stray' : 'all')
  const [kind, setKind] = useState<KindFilter>('any')
  const [query, setQuery] = useState('')
  const [limit, setLimit] = useState(pageSize)
  const owners = useAccountOwners(row.id, onChanged)
  const options = useMemo(() => ownerOptions(board), [board])
  const kinds = kindCounts(accounts)
  const { person, team, stray: strays } = holderCounts(accounts)
  const tab = chosen === 'team' && team === 0 ? 'stray' : chosen
  const shown = filterAccounts(accounts, tab, kind, query)
  return (
    <div className="ac-sys-detail">
      <FilterTabs
        label={d.tabs}
        tabs={[
          { id: 'all', label: d.all, count: accounts.length },
          { id: 'person' as const, label: d.person, count: person },
          ...(team > 0 ? [{ id: 'team' as const, label: d.team, count: team }] : []),
          { id: 'stray', label: d.stray, count: strays },
        ]}
        value={tab}
        onChange={(next) => {
          setTab(next)
          setLimit(pageSize)
        }}
      />
      {tab === 'stray' && strays > 0 ? (
        <FilterTabs
          label={d.kinds}
          tabs={[
            { id: 'any' as const, label: d.anyKind, count: strays },
            ...(['company', 'outside', 'service'] as const).map((id) => ({
              id,
              label: d.kind[id],
              count: kinds[id],
            })),
          ]}
          value={kind}
          onChange={(next) => {
            setKind(next)
            setLimit(pageSize)
          }}
        />
      ) : null}
      <SearchField label={d.search} value={query} onChange={setQuery} />
      <OwnerResult owners={owners} />
      {tab === 'stray' && strays > 0 ? <p className="ac-sys-owner-hint">{d.owner.hint}</p> : null}
      {shown.length === 0 ? (
        <ListEmpty title={d.none} clears="search" onClear={query.trim() ? () => setQuery('') : undefined} />
      ) : (
        <ul className="ac-sys-accounts">
          {shown.slice(0, limit).map((account) => (
            <AccountRow key={account.key} account={account} options={options} owners={owners} />
          ))}
        </ul>
      )}
      {shown.length > limit ? (
        <p className="ac-hero-more">
          <span className="e-muted">
            {interpolate(d.count, { shown: String(limit), total: String(shown.length) })}
          </span>
          <Button variant="tertiary" size="sm" onClick={() => setLimit(limit + pageSize)}>
            {d.more}
          </Button>
        </p>
      ) : null}
    </div>
  )
}

function ProblemDetail({ row, busy, onRead }: { row: SystemRow; busy: boolean; onRead: () => void }) {
  return (
    <div className="ac-sys-detail">
      <p className="ac-sys-problem-title">{t.accounts.problemTitle}</p>
      {row.reason ? <p className="e-muted">{row.reason}</p> : null}
      <div>
        <Button disabled={busy} onClick={onRead}>
          {busy ? t.reading : t.accounts.retry}
        </Button>
      </div>
    </div>
  )
}

function accountsLine(row: SystemRow) {
  return `${row.accounts} ${t.columns.accounts.toLowerCase()} · ${row.withPerson} ${t.columns.withPerson.toLowerCase()} · ${row.withoutPerson} ${t.columns.withoutPerson.toLowerCase()}`
}

export function SystemView({
  board,
  systemId,
  backTo,
  readState,
  onRead,
  onChanged,
}: {
  board: AccessBoard
  systemId: string
  backTo: string
  readState: ReadState
  onRead: () => void
  onChanged: () => void
}) {
  const row = useMemo(() => systemRows(board).find((item) => item.id === systemId), [board, systemId])
  if (!row)
    return (
      <EmptyState
        icon={PlugIcon}
        title={t.missing.title}
        text={t.missing.text}
        action={<ButtonLink to={backTo}>{t.missing.action}</ButtonLink>}
      />
    )
  const problem = hasProblem(row)
  return (
    <>
      <ModelHead
        eyebrow={messages.eyebrow}
        title={row.name}
        summary={problem ? undefined : accountsLine(row)}
      />
      <ReadNote state={readState} />
      {problem ? (
        <ProblemDetail row={row} busy={readState === 'busy'} onRead={onRead} />
      ) : (
        <SystemAccounts key={row.id} board={board} row={row} onChanged={onChanged} />
      )}
    </>
  )
}

export function SystemPage() {
  const { systemId = '' } = useParams()
  const backTo = `${systemsPath}${useListSearch()}`
  const { resource, readState, read, reload } = useBoardReading()
  const name =
    resource.status === 'ready' ? resource.data.reading.find((item) => item.id === systemId)?.name : undefined
  useEffect(() => {
    document.title = pageTitle(name ?? t.title)
  }, [name])
  return (
    <>
      <header className="e-top">
        <nav aria-label={t.breadcrumb} className="rc-crumb">
          <Link className="rc-crumb-link" to={backTo}>
            {t.title}
          </Link>
          {name ? (
            <>
              <CaretRight aria-hidden="true" />
              <span aria-current="page">{name}</span>
            </>
          ) : null}
        </nav>
      </header>
      <div className="e-body ac">
        <ResourceView
          resource={resource}
          loading={messages.loading}
          shape="table"
          heading
          tabs
          filters
          error={messages.failure}
        >
          {(board) => (
            <SystemView
              board={board}
              systemId={systemId}
              backTo={backTo}
              readState={readState}
              onRead={read}
              onChanged={reload}
            />
          )}
        </ResourceView>
      </div>
    </>
  )
}
