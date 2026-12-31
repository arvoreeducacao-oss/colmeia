import { CaretRight, WarningCircle } from '@phosphor-icons/react'
import { type ReactNode, useEffect, useId } from 'react'
import { Link } from 'react-router'
import type { TodayItem } from '../app/phone-entries.js'
import { leadsSomeone } from '../session/session.js'
import { useSession } from '../session/session-context.js'
import { pageTitle } from '../shell/page-header.js'
import { Avatar } from '../ui/avatar.js'
import { Bone } from '../ui/bone.js'
import { Button, ButtonLink } from '../ui/button.js'
import { StatusDot } from '../ui/status-dot.js'
import { useToday } from './frame.js'
import { phoneMessages } from './messages.js'
import { summaryOf, type Today, topicOf } from './today.js'

const text = phoneMessages.today

function RowText({ item }: { item: TodayItem }) {
  return (
    <>
      {item.at ? (
        <span className={item.at.quiet ? 'phn-row-at is-quiet' : 'phn-row-at'}>{item.at.label}</span>
      ) : null}
      {item.person ? <Avatar name={item.person.name} personId={item.person.id} /> : null}
      <span className="phn-row-text">
        <span className="phn-row-title">{item.title}</span>
        <span className="phn-row-detail">
          {item.warn ? <StatusDot status="warn" /> : null}
          <span className="phn-cut">{item.detail}</span>
        </span>
      </span>
    </>
  )
}

export function TodayRow({ item }: { item: TodayItem }) {
  if (item.action) {
    return (
      <li>
        <div className="phn-row">
          <RowText item={item} />
          <ButtonLink variant="tertiary" to={item.to}>
            {item.action}
          </ButtonLink>
        </div>
      </li>
    )
  }
  return (
    <li>
      <Link className="phn-row" to={item.to}>
        <RowText item={item} />
        <CaretRight className="phn-row-go" weight="bold" aria-hidden="true" />
      </Link>
    </li>
  )
}

function Group({
  title,
  counted = false,
  items,
}: {
  title: string
  counted?: boolean
  items: readonly TodayItem[]
}) {
  const id = useId()
  if (items.length === 0) return null
  return (
    <section className="phn-group" aria-labelledby={id}>
      <h2 className="phn-group-title" id={id}>
        {title}
        {counted ? <span className="phn-group-count">{items.length}</span> : null}
      </h2>
      <ul className={items.some((item) => item.person) ? 'phn-rows with-photos' : 'phn-rows'}>
        {items.map((item) => (
          <TodayRow key={item.id} item={item} />
        ))}
      </ul>
    </section>
  )
}

function LeadCard({ lead }: { lead: NonNullable<Today['lead']> }) {
  const { item, urgent, deciding } = lead
  const card = item.lead
  if (!card) return null
  const tone = 'tone' in card && card.tone ? card.tone : urgent ? 'risk' : deciding ? 'person' : 'warn'
  return (
    <section className="phn-lead" aria-label={topicOf(lead)}>
      <p className="phn-lead-topic">
        <StatusDot status={tone} />
        <span className="phn-cut">{topicOf(lead)}</span>
      </p>
      {'body' in card ? (
        card.body
      ) : (
        <>
          <h2 className="phn-lead-title">{card.title}</h2>
          <p className="phn-lead-text">{card.text}</p>
          <ButtonLink variant="primary" to={item.to}>
            {card.action}
          </ButtonLink>
        </>
      )}
    </section>
  )
}

function BoneRow({ photo, widths }: { photo: boolean; widths: [string, string] }) {
  return (
    <div className="phn-row">
      {photo ? <Bone className="phn-bone-photo" round /> : null}
      <span className="phn-row-text">
        <Bone width={widths[0]} height={15} />
        <Bone width={widths[1]} height={11} />
      </span>
    </div>
  )
}

export function TodayBones({ leads }: { leads: boolean }) {
  return (
    <div className="phn-today" role="status" aria-live="polite" aria-busy="true">
      <span className="e-visually-hidden">{text.loading}</span>
      <div className="phn-bones" aria-hidden="true">
        <div className="phn-summary">
          <Bone width={leads ? '54%' : '62%'} height={14} />
        </div>
        <div className="phn-lead">
          <Bone width="44%" height={13} />
          {leads ? (
            <>
              <div className="phn-bone-person">
                <Bone className="phn-bone-photo is-large" round />
                <span className="phn-row-text">
                  <Bone width="54%" height={18} />
                  <Bone width="40%" height={12} />
                </span>
              </div>
              <Bone width="100%" height={96} />
              <Bone width="70%" height={13} />
            </>
          ) : (
            <>
              <Bone width="66%" height={20} />
              <Bone width="88%" height={12} />
              <Bone width="52%" height={12} />
            </>
          )}
          <Bone width="100%" height={46} />
        </div>
        <div className="phn-group">
          <span className="phn-group-title">
            <Bone width="92px" height={14} />
          </span>
          <BoneRow photo={leads} widths={['46%', '62%']} />
          <BoneRow photo={leads} widths={['58%', '40%']} />
          <BoneRow photo={leads} widths={['40%', '54%']} />
        </div>
      </div>
    </div>
  )
}

function Trouble({ onRetry }: { onRetry: () => void }) {
  return (
    <section className="phn-trouble" role="alert">
      <WarningCircle weight="bold" aria-hidden="true" />
      <h2>{text.error.title}</h2>
      <p>{text.error.text}</p>
      <Button onClick={onRetry}>{text.error.retry}</Button>
    </section>
  )
}

export function TodayView({ today, leads }: { today: Today; leads: boolean }): ReactNode {
  if (today.status === 'loading') return <TodayBones leads={leads} />
  if (today.status === 'error') return <Trouble onRetry={today.retry} />
  const summary = summaryOf(today, leads)
  return (
    <div className="phn-today">
      <p className="phn-summary">
        {summary.strong ? <b>{summary.strong}</b> : null}
        {summary.rest}
      </p>
      {today.failed ? (
        <div className="phn-partial" role="status">
          <span>{text.partial.text}</span>
          <Button variant="tertiary" onClick={today.retry}>
            {text.partial.retry}
          </Button>
        </div>
      ) : null}
      {today.lead ? <LeadCard key={today.lead.item.id} lead={today.lead} /> : null}
      {today.groups.map(({ id, items }) => (
        <Group key={id} title={text.groups[id]} counted items={items} />
      ))}
      <Group title={text.groups.office} items={today.office} />
      <Group title={text.groups.people_ops} items={today.peopleOps} />
    </div>
  )
}

export function TodayPage() {
  const session = useSession()
  const today = useToday()
  useEffect(() => {
    document.title = pageTitle(text.title)
  }, [])
  return <TodayView today={today} leads={leadsSomeone(session)} />
}
