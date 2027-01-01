import { CaretDown, ChatCircleText, Plus } from '@phosphor-icons/react'
import { useCallback, useState } from 'react'
import { Link } from 'react-router'
import { announceChange, useResource } from '../../api/use-resource.js'
import { interpolate, plural } from '../../i18n/format.js'
import { haptic } from '../../phone/app-bridge.js'
import { BarSlot } from '../../phone/bar-slot.js'
import { PhoneEmpty } from '../../phone/empty.js'
import { usePhoneNotice } from '../../phone/frame.js'
import { PhoneGroup } from '../../phone/rows.js'
import { PhoneSearch } from '../../phone/search.js'
import { PhoneTrouble } from '../../phone/trouble.js'
import { useSession } from '../../session/session-context.js'
import { PageHeader } from '../../shell/page-header.js'
import { Avatar } from '../../ui/avatar.js'
import { Bone } from '../../ui/bone.js'
import { Button, ButtonLink } from '../../ui/button.js'
import { Dialog } from '../../ui/dialog.js'
import { useUrlFilters } from '../../ui/list-link.js'
import { RadioGroup } from '../../ui/radio-group.js'
import { StatusDot } from '../../ui/status-dot.js'
import { type FeedbackItem, loadMine, type Mine, type PersonBrief } from './api.js'
import { adjustRoute, itemRoute, startRoutes } from './feedback-routes.js'
import { feedbackMessages as t } from './messages.js'
import { type Answer, useDecision } from './phone-decision.js'
import { isLate, itemLine, openLine } from './phone-feedback-state.js'
import { capitalized, excerpt, shownItems, type Tab, tabIds, whenText } from './view.js'

const own = t.phone

export function WaitingCard({
  item,
  onDecide,
}: {
  item: FeedbackItem
  onDecide: (item: FeedbackItem, answer: Answer) => Promise<void>
}) {
  const [busy, setBusy] = useState<Answer | null>(null)
  const run = async (answer: Answer) => {
    if (busy) return
    setBusy(answer)
    await onDecide(item, answer)
    setBusy(null)
  }
  return (
    <section className="phn-lead" aria-labelledby="fk-waiting">
      <p className="phn-lead-topic">
        <StatusDot status="person" />
        {own.only}
      </p>
      <h2 className="phn-lead-title" id="fk-waiting">
        {interpolate(t.item.yours, { name: item.receiver.name })}
      </h2>
      <figure className="fk-quote">
        <blockquote className="e-copyable">{`“${excerpt(item)}”`}</blockquote>
        <figcaption>{capitalized(whenText(item))}</figcaption>
      </figure>
      <div className="fk-answers">
        <Button variant="primary" aria-busy={busy === 'confirm'} onClick={() => void run('confirm')}>
          {busy === 'confirm' ? t.item.busy : t.item.confirm}
        </Button>
        <ButtonLink to={adjustRoute(item.id)}>{t.waiting.adjust}</ButtonLink>
        <Button aria-busy={busy === 'refuse'} onClick={() => void run('refuse')}>
          {item.source === 'heard' ? t.waiting.refuse : t.waiting.discard}
        </Button>
      </div>
    </section>
  )
}

function MoreWaiting({ items }: { items: readonly FeedbackItem[] }) {
  if (items.length === 0) return null
  return (
    <section aria-labelledby="fk-more">
      <h2 className="phn-group-title" id="fk-more">
        {plural(items.length, own.more)}
      </h2>
      <ul className="phn-rows with-photos">
        {items.map((item) => (
          <li key={item.id}>
            <Link className="phn-row" to={adjustRoute(item.id)}>
              <Avatar name={item.receiver.name} personId={item.receiver.id} />
              <span className="phn-row-text">
                <span className="phn-row-title">
                  {interpolate(t.waiting.to, { name: item.receiver.name })}
                </span>
                <span className="phn-row-detail">{capitalized(whenText(item))}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}

export function FeedbackRows({
  items,
  tab,
  viewerId,
}: {
  items: readonly FeedbackItem[]
  tab: Tab
  viewerId: string
}) {
  return (
    <ul className="phn-rows with-photos fk-rows">
      {items.map((item) => {
        const line = itemLine(item, tab, viewerId)
        return (
          <li key={item.id}>
            <Link className="phn-row" to={itemRoute(item.id, tab)}>
              <Avatar name={line.person.name} personId={line.person.id} />
              <span className="phn-row-text">
                <span className="phn-row-title">{line.title}</span>
                {line.from ? <span className="phn-row-detail">{line.from}</span> : null}
                <span className="fk-excerpt">{line.text}</span>
              </span>
              <span className="fk-day">{line.day}</span>
            </Link>
          </li>
        )
      })}
    </ul>
  )
}

function Open({ open, viewerId }: { open: Mine['open']; viewerId: string }) {
  if (open.length === 0) return null
  return (
    <PhoneGroup id="fk-open" title={t.open.title} count={open.length}>
      <ul className="phn-rows with-photos">
        {open.map((item) => {
          const line = openLine(item, viewerId)
          return (
            <li key={item.id}>
              <div className="phn-row">
                <Avatar name={line.person.name} personId={line.person.id} />
                <span className="phn-row-text">
                  <span className="phn-row-title">{line.title}</span>
                  <span className="phn-row-detail fk-state">
                    <StatusDot status={line.status} />
                    {line.detail}
                  </span>
                  {line.topic ? <span className="phn-row-detail">{line.topic}</span> : null}
                </span>
              </div>
            </li>
          )
        })}
      </ul>
    </PhoneGroup>
  )
}

function PersonFilter({
  people,
  value,
  onChange,
}: {
  people: readonly PersonBrief[]
  value: string
  onChange: (personId: string) => void
}) {
  const [open, setOpen] = useState(false)
  const chosen = people.find(({ id }) => id === value)
  return (
    <>
      <button
        type="button"
        className="fk-pick"
        aria-haspopup="dialog"
        onClick={() => {
          haptic('tap')
          setOpen(true)
        }}
      >
        <span className="e-visually-hidden">{t.person}: </span>
        <span className="phn-cut">{chosen?.name ?? t.everyone}</span>
        <CaretDown weight="bold" aria-hidden="true" />
      </button>
      <Dialog open={open} onClose={() => setOpen(false)} title={t.person}>
        <RadioGroup
          label={t.person}
          hideLabel
          className="fk-options"
          options={[
            { value: '', label: t.everyone },
            ...people.map(({ id, name }) => ({ value: id, label: name })),
          ]}
          value={chosen?.id ?? ''}
          onChange={(next) => {
            haptic('pick')
            onChange(next)
            setOpen(false)
          }}
        />
      </Dialog>
    </>
  )
}

function emptyText(tab: Tab, query: string, person: PersonBrief | undefined): string {
  const wanted = query.trim()
  if (!wanted) return t.empty[tab]
  return person
    ? interpolate(own.nonePerson, { name: person.name, text: wanted })
    : interpolate(own.none, { text: wanted })
}

export function teamReceivers(data: Pick<Mine, 'team'>): PersonBrief[] {
  const receivers = new Map(data.team.map(({ receiver }) => [receiver.id, receiver] as const))
  return [...receivers.values()].toSorted((a, b) => a.name.localeCompare(b.name, 'pt-BR'))
}

export function FeedbackView({
  data,
  viewerId,
  onDecide,
}: {
  data: Mine
  viewerId: string
  onDecide: (item: FeedbackItem, answer: Answer) => Promise<boolean>
}) {
  const [filters, change] = useUrlFilters({ tab: 'received', q: '', person: '' })
  const tabs = tabIds.filter((id) => id !== 'team' || data.leads)
  const tab = tabs.find((id) => id === filters.tab) ?? 'received'
  const people = teamReceivers(data)
  const person = tab === 'team' ? people.find(({ id }) => id === filters.person) : undefined
  const items = shownItems(data[tab], { query: filters.q.trim(), personId: person?.id ?? '' })
  const [first, ...more] = data.waiting
  const nothing = [data.waiting, data.received, data.given, data.team, data.open].every(
    (list) => list.length === 0,
  )
  if (nothing)
    return (
      <PhoneEmpty
        icon={ChatCircleText}
        title={t.empty.title}
        text={t.empty.text}
        action={data.enabled ? <ButtonLink to={startRoutes.ask}>{t.start.ask.open}</ButtonLink> : undefined}
      />
    )
  return (
    <>
      {first ? (
        <WaitingCard
          key={first.id}
          item={first}
          onDecide={async (item, answer) => {
            if ((await onDecide(item, answer)) && answer === 'confirm')
              change({ tab: 'given', q: '', person: '' })
          }}
        />
      ) : null}
      <MoreWaiting items={more} />
      <div className="fk-bar">
        <RadioGroup
          label={t.tabs.label}
          hideLabel
          look="plain"
          className={tabs.length === 2 ? 'phn-seg is-wide' : 'phn-seg fk-three'}
          options={tabs.map((id) => ({ value: id, label: t.tabs[id] }))}
          value={tab}
          onChange={(next) => {
            haptic('pick')
            change({ tab: next })
          }}
        />
        {data[tab].length > 0 ? (
          <PhoneSearch label={t.search} value={filters.q} onChange={(q) => change({ q })} />
        ) : null}
        {tab === 'team' && people.length > 1 ? (
          <PersonFilter people={people} value={filters.person} onChange={(id) => change({ person: id })} />
        ) : null}
      </div>
      {items.length === 0 ? (
        <p className="fk-none" role="status">
          {emptyText(tab, filters.q, person)}
        </p>
      ) : (
        <FeedbackRows items={items} tab={tab} viewerId={viewerId} />
      )}
      {tab === 'team' || filters.q.trim() ? null : <Open open={data.open} viewerId={viewerId} />}
    </>
  )
}

export function FeedbackBones() {
  return (
    <div role="status" aria-live="polite" aria-busy="true">
      <span className="e-visually-hidden">{t.loading}</span>
      <div className="phn-bones" aria-hidden="true">
        <div className="fk-bar">
          <Bone width="100%" height={44} />
          <Bone width="100%" height={48} />
        </div>
        {['78%', '64%', '86%'].map((width) => (
          <div key={width} className="phn-row">
            <Bone className="phn-bone-photo" round />
            <span className="phn-row-text">
              <Bone width="46%" height={15} />
              <Bone width={width} height={11} />
            </span>
          </div>
        ))}
      </div>
    </div>
  )
}

export function PhoneFeedbackPage() {
  const session = useSession()
  const notify = usePhoneNotice()
  const resource = useResource(loadMine, { live: true })
  const loaded = resource.status === 'ready' ? resource.data : null
  const [saved, setSaved] = useState<{ after: Mine | null; mine: Mine } | null>(null)
  const data = saved && (!loaded || saved.after === loaded) ? saved.mine : loaded
  const decideOn = useDecision(useCallback((mine: Mine) => setSaved({ after: loaded, mine }), [loaded]))
  const onDecide = async (item: FeedbackItem, answer: Answer): Promise<boolean> => {
    try {
      await decideOn(item, answer)
      return true
    } catch (error) {
      haptic('wrong')
      if (isLate(error)) {
        notify({ tone: 'warn', text: own.late })
        announceChange()
      } else
        notify({
          tone: 'risk',
          text: own.failed,
          action: { label: own.retry, run: () => void onDecide(item, answer) },
        })
      return false
    }
  }
  return (
    <>
      <PageHeader title={t.title} />
      {data?.enabled ? (
        <BarSlot>
          <Link className="phn-glass" to={startRoutes.ask} aria-label={t.today.ask}>
            <Plus weight="bold" aria-hidden="true" />
          </Link>
        </BarSlot>
      ) : null}
      {data ? <FeedbackView data={data} viewerId={session.person.id} onDecide={onDecide} /> : null}
      {!data && resource.status === 'loading' ? <FeedbackBones /> : null}
      {!data && resource.status === 'error' ? (
        <PhoneTrouble {...t.failure} onRetry={() => resource.retry?.()} />
      ) : null}
    </>
  )
}
