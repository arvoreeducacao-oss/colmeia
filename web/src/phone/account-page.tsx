import { CaretRight } from '@phosphor-icons/react'
import { useEffect, useState } from 'react'
import { Link, Navigate } from 'react-router'
import type { Feature } from '../app/feature.js'
import { shownAddress, tellRoute } from '../app/no-trace.js'
import { plural } from '../i18n/format.js'
import { hasPeopleOpsAccess } from '../session/session.js'
import { useSession } from '../session/session-context.js'
import { messages } from '../shell/messages.js'
import { modeHome, type NavItem, type NavSlot } from '../shell/nav.js'
import { useNav } from '../shell/nav-context.js'
import { NavCountsProvider, useNavCounts } from '../shell/nav-counts.js'
import { pageTitle } from '../shell/page-header.js'
import { Avatar } from '../ui/avatar.js'
import { Button } from '../ui/button.js'
import { Dialog } from '../ui/dialog.js'
import { BuildingsIcon, SignOutIcon } from '../ui/icons.js'
import { StatusDot } from '../ui/status-dot.js'
import { accountGroupsOf } from './destinations.js'
import { usePhoneFrame, useToday } from './frame.js'
import { phoneMessages } from './messages.js'
import { usePhone } from './use-phone.js'

const text = phoneMessages.accountPage

const countForms: Partial<Record<NavSlot, { one: string; other: string }>> = text.counts
const notices: Partial<Record<NavSlot, { open: string }>> = messages.nav.notices

function Extra({ item }: { item: NavItem }) {
  const count = useNavCounts()[item.slot] ?? 0
  if (count === 0) return null
  const notice = notices[item.slot]
  if (notice) {
    return (
      <span className="phn-menu-extra">
        <StatusDot status="warn" />
        {notice.open}
      </span>
    )
  }
  const forms = countForms[item.slot]
  return <span className="phn-menu-extra">{forms ? plural(count, forms) : count}</span>
}

function MenuRow({ item }: { item: NavItem }) {
  const Icon = item.icon
  return (
    <li>
      <Link className="phn-menu-row" to={item.to}>
        <Icon weight="bold" aria-hidden="true" />
        <span className="phn-cut">{item.label}</span>
        <Extra item={item} />
        <CaretRight className="phn-row-go" weight="bold" aria-hidden="true" />
      </Link>
    </li>
  )
}

function GatedMenuRow({ useVisible, item }: { useVisible: () => boolean; item: NavItem }) {
  return useVisible() ? <MenuRow item={item} /> : null
}

function Position({ usePosition }: { usePosition: () => string | undefined }) {
  const position = usePosition()
  return position ? <p className="phn-own-position">{position}</p> : null
}

function positionReader(features: readonly Feature[]) {
  return features.find((feature) => feature.usePosition)?.usePosition
}

function PeopleOpsCard() {
  const home = modeHome(useNav(), 'people_ops')
  const [work] = useToday().peopleOps
  if (!home) return null
  return (
    <Link className="phn-people-ops" to={home}>
      <BuildingsIcon weight="bold" aria-hidden="true" />
      <span className="phn-row-text">
        <span className="phn-row-title">{text.peopleOps}</span>
        {work ? <span className="phn-row-detail">{work.title}</span> : null}
      </span>
      <CaretRight className="phn-row-go" weight="bold" aria-hidden="true" />
    </Link>
  )
}

function LeaveSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { signOut } = usePhoneFrame()
  return (
    <Dialog open={open} onClose={onClose} title={text.leave.title}>
      <p className="phn-sheet-text">{text.leave.text}</p>
      <div className="phn-sheet-actions">
        <Button variant="primary" onClick={signOut}>
          {text.leave.confirm}
        </Button>
        <Button onClick={onClose}>{text.leave.stay}</Button>
      </div>
    </Dialog>
  )
}

export function AccountView() {
  const session = useSession()
  const nav = useNav()
  const { destinations, features } = usePhoneFrame()
  const [leaving, setLeaving] = useState(false)
  const groups = accountGroupsOf(nav, destinations)
  const usePosition = positionReader(features)
  useEffect(() => {
    document.title = pageTitle(text.title)
  }, [])
  return (
    <NavCountsProvider items={groups.flat().filter(({ quiet }) => !quiet)}>
      <div className="phn-own">
        <div className="phn-own-head">
          <Avatar name={session.person.name} personId={session.person.id} size="lg" />
          <div className="phn-row-text">
            <h2 className="phn-own-name">{session.person.name}</h2>
            {usePosition && !session.trainingOnly ? <Position usePosition={usePosition} /> : null}
          </div>
        </div>
        {hasPeopleOpsAccess(session) ? <PeopleOpsCard /> : null}
        <nav aria-label={text.menu}>
          {groups.map((items) => (
            <ul key={items[0]?.slot} className="phn-menu">
              {items.map((item) =>
                item.useVisible ? (
                  <GatedMenuRow key={item.slot} useVisible={item.useVisible} item={item} />
                ) : (
                  <MenuRow key={item.slot} item={item} />
                ),
              )}
            </ul>
          ))}
        </nav>
        <div className="phn-menu">
          <button type="button" className="phn-menu-row" onClick={() => setLeaving(true)}>
            <SignOutIcon weight="bold" aria-hidden="true" />
            <span className="phn-cut">{text.signOut}</span>
          </button>
        </div>
        <p className="phn-own-tell">
          <Link to={tellRoute} mask={shownAddress}>
            {text.tell}
          </Link>
        </p>
        <LeaveSheet open={leaving} onClose={() => setLeaving(false)} />
      </div>
    </NavCountsProvider>
  )
}

export function AccountPage() {
  return usePhone() ? <AccountView /> : <Navigate to="/" replace />
}
