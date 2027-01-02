import { NavLink, useLocation } from 'react-router'
import { useSession } from '../../session/session-context.js'
import {
  BrowserIcon,
  ClockIcon,
  EarIcon,
  FlowArrowIcon,
  IdentificationBadgeIcon,
  LinkIcon,
  MedalIcon,
  SparkleIcon,
} from '../../ui/icons.js'
import { useStrip } from '../../ui/strip.js'
import { readsStandout } from '../standout/api.js'
import { messages } from './messages.js'

const tabClass = ({ isActive }: { isActive: boolean }) => (isActive ? 'on' : undefined)

export function SettingsTabs() {
  const session = useSession()
  const strip = useStrip<HTMLElement>(useLocation().pathname)
  return (
    <nav ref={strip} className="sg-tabs" aria-label={messages.tabs.label}>
      <NavLink to="/settings/flows" className={tabClass}>
        <FlowArrowIcon aria-hidden="true" />
        {messages.tabs.flows}
      </NavLink>
      <NavLink to="/settings/listening" className={tabClass}>
        <EarIcon aria-hidden="true" />
        {messages.tabs.listening}
      </NavLink>
      <NavLink to="/settings/agents" className={tabClass}>
        <SparkleIcon aria-hidden="true" />
        {messages.tabs.agents}
      </NavLink>
      {readsStandout(session) ? (
        <NavLink to="/settings/standout" className={tabClass}>
          <MedalIcon aria-hidden="true" />
          {messages.tabs.standout}
        </NavLink>
      ) : null}
      <NavLink to="/settings/time-clock" className={tabClass}>
        <ClockIcon aria-hidden="true" />
        {messages.tabs.timeClock}
      </NavLink>
      <NavLink to="/settings/positions" className={tabClass}>
        <IdentificationBadgeIcon aria-hidden="true" />
        {messages.tabs.positions}
      </NavLink>
      <NavLink to="/settings/links" className={tabClass}>
        <LinkIcon aria-hidden="true" />
        {messages.tabs.links}
      </NavLink>
      <NavLink to="/settings/public-page" className={tabClass}>
        <BrowserIcon aria-hidden="true" />
        {messages.tabs.publicPage}
      </NavLink>
    </nav>
  )
}
