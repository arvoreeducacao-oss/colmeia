import { CaretLeft, X } from '@phosphor-icons/react'
import { type ReactNode, useEffect, useMemo, useState } from 'react'
import { Link, Outlet, ScrollRestoration, useLocation, useMatches, useNavigationType } from 'react-router'
import { useOffline } from '../api/network.js'
import type { Feature, RouteHandle } from '../app/feature.js'
import { interpolate, longDate, todayIn } from '../i18n/format.js'
import { displayName } from '../session/session.js'
import { useSession } from '../session/session-context.js'
import { messages } from '../shell/messages.js'
import { type Nav, type NavItem, tabLabel } from '../shell/nav.js'
import { NavCount, NavCountsProvider, useNavCounts } from '../shell/nav-counts.js'
import { NewVersionNotice, SessionEndedNotice } from '../shell/notices.js'
import { Avatar } from '../ui/avatar.js'
import { SearchIcon } from '../ui/bar-icons.js'
import { CalendarSheetContext } from '../ui/calendar-sheet.js'
import { type FrameTitle, FrameTitleContext } from '../ui/frame-title.js'
import { HoldContext } from '../ui/hold.js'
import { useStrip } from '../ui/strip.js'
import { appBar, haptic } from './app-bridge.js'
import { BarSlotContext } from './bar-slot.js'
import { BarTitleContext } from './bar-title.js'
import {
  accountRoute,
  type Destination,
  destinationsOf,
  ownItems,
  type Place,
  placeAt,
} from './destinations.js'
import { useDocumentTitle, useKeyboardOpen, usePhoneDocument } from './document-frame.js'
import { PhoneFrameContext } from './frame.js'
import { useFreshVersion } from './fresh-version.js'
import { parentOfPage, useGoBack } from './go-back.js'
import { phoneMessages } from './messages.js'
import { OfflineBand } from './offline.js'
import { PhoneBar } from './phone-bar.js'
import { PhoneNoticeHost } from './phone-notice.js'
import { screenKeys } from './screen-key.js'
import { TodayProvider } from './today-provider.js'

function AccountLink() {
  const session = useSession()
  return (
    <Link
      to={accountRoute}
      className="phn-account-link"
      aria-label={interpolate(phoneMessages.account, { name: displayName(session) })}
    >
      <Avatar name={session.person.name} personId={session.person.id} />
    </Link>
  )
}

function Tab({ item, current }: { item: NavItem; current: boolean }) {
  const counts = useNavCounts()
  return (
    <Link
      to={item.to}
      replace
      aria-current={current ? 'page' : undefined}
      onClick={() => {
        if (!current) haptic('pick')
      }}
    >
      <span>
        {tabLabel(item)}
        <NavCount count={counts[item.slot] ?? 0} strong={item.strongBadge} />
      </span>
    </Link>
  )
}

function GatedTab({ useVisible, ...tab }: { useVisible: () => boolean; item: NavItem; current: boolean }) {
  return useVisible() ? <Tab {...tab} /> : null
}

function RootTabs({ destination, item }: { destination: Destination; item: NavItem }) {
  const strip = useStrip<HTMLElement>(item.slot)
  if (destination.opensInside || destination.items.length < 2) return null
  return (
    <nav ref={strip} className="phn-tabs" aria-label={destination.title}>
      {destination.items.map((candidate) => {
        const tab = { item: candidate, current: candidate === item }
        return candidate.useVisible ? (
          <GatedTab key={candidate.slot} useVisible={candidate.useVisible} {...tab} />
        ) : (
          <Tab key={candidate.slot} {...tab} />
        )
      })}
    </nav>
  )
}

function FindLink({ item }: { item: NavItem }) {
  if (!item.find) return null
  return (
    <Link to={item.find.to} className="phn-find" aria-label={item.find.label}>
      <span>
        <SearchIcon weight="bold" aria-hidden="true" />
      </span>
    </Link>
  )
}

function RootHeader({
  place,
  slotRef,
}: {
  place: Extract<Place, { kind: 'today' | 'root' }>
  slotRef: (slot: HTMLElement | null) => void
}) {
  return (
    <header className="phn-head">
      {place.kind === 'today' ? <p className="phn-date">{longDate(todayIn())}</p> : null}
      <div className="phn-head-line">
        <h1>{place.kind === 'today' ? phoneMessages.titles.today : place.destination.title}</h1>
        {place.kind === 'root' ? <FindLink item={place.item} /> : null}
        <div className="phn-head-slot" ref={slotRef} />
        <AccountLink />
      </div>
      {place.kind === 'root' ? <RootTabs destination={place.destination} item={place.item} /> : null}
    </header>
  )
}

function useRouteHandle(): { closes: boolean; parent?: string; quietTitle?: string } {
  const matches = useMatches().map(({ handle, params }) => ({
    ...(handle as RouteHandle | undefined),
    params,
  }))
  const own = matches.findLast(({ parentOf }) => parentOf)
  return {
    closes: matches.some(({ closes }) => closes),
    parent: own?.parentOf?.(own.params),
    quietTitle: matches.findLast(({ quietTitle }) => quietTitle)?.quietTitle,
  }
}

function InnerHeader({
  title,
  parent,
  slotRef,
}: {
  title: string
  parent: string
  slotRef: (slot: HTMLElement | null) => void
}) {
  const own = useRouteHandle()
  const { pathname } = useLocation()
  const { closes, quietTitle } = own
  const Title = quietTitle ? 'h2' : 'h1'
  const goBack = useGoBack(parentOfPage(pathname, parent, own.parent))
  const Icon = closes ? X : CaretLeft
  return (
    <header className="phn-bar">
      <button
        type="button"
        className="phn-glass"
        aria-label={closes ? phoneMessages.close : phoneMessages.back}
        onClick={() => {
          haptic('tap')
          goBack()
        }}
      >
        <Icon weight="bold" aria-hidden="true" />
      </button>
      <Title className="phn-bar-title">{title}</Title>
      <div className="phn-bar-slot" ref={slotRef} />
    </header>
  )
}

export function frameTitleOf(place: Place, title: string): FrameTitle {
  if (place.kind !== 'inner') return () => true
  return (shown: ReactNode) => shown === title
}

function useOpenedTap(inner: boolean) {
  const { key } = useLocation()
  const opened = useNavigationType() === 'PUSH' && inner
  useEffect(() => {
    if (key && opened) haptic('tap')
  }, [key, opened])
}

const noItems: readonly NavItem[] = []

export function PhoneShell({
  features,
  nav,
  onSignOut,
}: {
  features: readonly Feature[]
  nav: Nav
  onSignOut: () => void
}) {
  const session = useSession()
  const { pathname, search } = useLocation()
  const trainingOnly = session.trainingOnly === true
  const destinations = useMemo(() => destinationsOf(nav, { trainingOnly }), [nav, trainingOnly])
  const place = placeAt(nav, destinations, { pathname, search })
  const [getKey] = useState(() => screenKeys(ownItems(nav).flatMap(({ opens }) => opens ?? [])))
  const [barSlot, setBarSlot] = useState<HTMLElement | null>(null)
  const [inApp] = useState(() => appBar() !== null)
  const typing = useKeyboardOpen()
  const offline = useOffline()
  const documentTitle = useDocumentTitle(pathname)
  const [barTitle, setBarTitle] = useState<string | null>(null)
  const frame = useMemo(
    () => ({ features, destinations, signOut: onSignOut }),
    [features, destinations, onSignOut],
  )

  const active = place.kind === 'today' ? 'today' : place.kind === 'root' ? place.destination.id : null
  const barred = active !== null && destinations.length > 1 && !typing
  const bar = barred ? (inApp ? 'app' : 'page') : 'none'
  usePhoneDocument(bar)
  useOpenedTap(place.kind === 'inner')
  const { closes, quietTitle } = useRouteHandle()
  useFreshVersion(closes)

  const title = place.kind === 'inner' ? (barTitle ?? quietTitle ?? place.item?.label ?? documentTitle) : ''

  return (
    <PhoneFrameContext.Provider value={frame}>
      <TodayProvider features={features}>
        <PhoneNoticeHost>
          <NavCountsProvider
            items={
              place.kind === 'root' && !place.destination.opensInside ? place.destination.items : noItems
            }
          >
            <div className="phn" data-place={place.kind} data-bar={bar}>
              <a className="skip-link" href="#content">
                {messages.skipToContent}
              </a>
              <div className="phn-status" aria-hidden="true" />
              <OfflineBand />
              {place.kind === 'inner' ? (
                <InnerHeader title={title} parent={place.parent} slotRef={setBarSlot} />
              ) : (
                <RootHeader place={place} slotRef={setBarSlot} />
              )}
              <main id="content" className="main phn-main" tabIndex={-1}>
                <SessionEndedNotice />
                <NewVersionNotice />
                <FrameTitleContext.Provider value={frameTitleOf(place, title)}>
                  <CalendarSheetContext.Provider value={true}>
                    <BarSlotContext.Provider value={barSlot}>
                      <BarTitleContext.Provider value={setBarTitle}>
                        <HoldContext.Provider value={offline ? phoneMessages.offline.hold : null}>
                          <Outlet key={pathname} />
                        </HoldContext.Provider>
                      </BarTitleContext.Provider>
                    </BarSlotContext.Provider>
                  </CalendarSheetContext.Provider>
                </FrameTitleContext.Provider>
              </main>
              <PhoneBar kind={bar} destinations={destinations} active={active} />
            </div>
          </NavCountsProvider>
        </PhoneNoticeHost>
      </TodayProvider>
      <ScrollRestoration getKey={getKey} />
    </PhoneFrameContext.Provider>
  )
}
