import { X } from '@phosphor-icons/react'
import { useEffect, useMemo, useState } from 'react'
import { Outlet, useLocation, useNavigate } from 'react-router'
import type { Feature } from '../app/feature.js'
import { homeRoute, phoneMode } from '../phone/destinations.js'
import { PhoneShell } from '../phone/phone-shell.js'
import { usePhone } from '../phone/use-phone.js'
import { signOut } from '../session/session.js'
import { useSession } from '../session/session-context.js'
import { ListIcon } from '../ui/icons.js'
import { BrandMark } from './brand-mark.js'
import { messages } from './messages.js'
import {
  accountItems,
  activeNavItem,
  availableModes,
  buildNav,
  defaultMode,
  modeHome,
  type NavMode,
  navItems,
} from './nav.js'
import { NavProvider } from './nav-context.js'
import { NavCountsProvider } from './nav-counts.js'
import { HomeNotices, NewVersionNotice, SessionEndedNotice } from './notices.js'
import { Sidebar } from './sidebar.js'

const sidebarId = 'colmeia-sidebar'

export function Shell({ features }: { features: readonly Feature[] }) {
  const session = useSession()
  const nav = useMemo(() => buildNav(features, session), [features, session])
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const active = activeNavItem(nav, pathname)
  const [chosenMode, setChosenMode] = useState<NavMode>(active?.mode ?? defaultMode(session))
  const [menuOpen, setMenuOpen] = useState(false)
  const mode = active?.mode ?? chosenMode
  const phone = usePhone()
  const onPhone = phone && phoneMode(nav, pathname, chosenMode) === 'me'
  const counted = useMemo(() => [...new Set([...navItems(nav, mode), ...accountItems(nav)])], [nav, mode])
  const landing = availableModes(session).some((candidate) => modeHome(nav, candidate) === pathname)

  useEffect(() => {
    if (onPhone) setChosenMode('me')
    else if (active) setChosenMode(active.mode)
  }, [active, onPhone])

  useEffect(() => {
    if (pathname) setMenuOpen(false)
  }, [pathname])

  useEffect(() => {
    if (!menuOpen) return
    const close = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !event.defaultPrevented) setMenuOpen(false)
    }
    window.addEventListener('keydown', close)
    return () => window.removeEventListener('keydown', close)
  }, [menuOpen])

  const changeMode = (next: NavMode) => {
    setChosenMode(next)
    const home = phone && next === 'me' ? homeRoute : modeHome(nav, next)
    if (home) navigate(home)
  }

  const leave = () => {
    signOut().finally(() => window.location.assign('/sign-in'))
  }

  if (onPhone) {
    return (
      <NavProvider nav={nav}>
        <PhoneShell features={features} nav={nav} onSignOut={leave} />
      </NavProvider>
    )
  }

  return (
    <NavProvider nav={nav}>
      <NavCountsProvider items={counted}>
        <div className="app" data-menu={menuOpen ? 'open' : 'closed'}>
          <a className="skip-link" href="#content">
            {messages.skipToContent}
          </a>
          <header className="app-top">
            <span className="sb-ws">
              <BrandMark />
              {messages.brand}
            </span>
            <button
              type="button"
              className="e-btn e-btn-quiet app-menu-button"
              aria-expanded={menuOpen}
              aria-controls={sidebarId}
              aria-label={menuOpen ? messages.closeMenu : messages.openMenu}
              onClick={() => setMenuOpen((open) => !open)}
            >
              {menuOpen ? <X aria-hidden="true" /> : <ListIcon aria-hidden="true" />}
            </button>
          </header>
          <Sidebar
            id={sidebarId}
            nav={nav}
            mode={mode}
            active={active}
            session={session}
            onModeChange={changeMode}
            onSignOut={leave}
          />
          <button
            type="button"
            className="app-scrim"
            tabIndex={-1}
            aria-hidden="true"
            onClick={() => setMenuOpen(false)}
          />
          <main id="content" className="main" tabIndex={-1}>
            <SessionEndedNotice />
            <NewVersionNotice />
            {landing ? <HomeNotices features={features} /> : null}
            <Outlet key={pathname} />
          </main>
        </div>
      </NavCountsProvider>
    </NavProvider>
  )
}
