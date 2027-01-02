import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import { plural } from '../i18n/format.js'
import { BarGlyph, barIcons } from '../ui/bar-icons.js'
import { haptic } from './app-bridge.js'
import { AskSheet } from './ask-sheet.js'
import { askId, barContent, type Destination, type DestinationId } from './destinations.js'
import { useToday } from './frame.js'
import { phoneMessages } from './messages.js'
import { useAppBar } from './use-app-bar.js'

export function toTop(): void {
  const calm = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  window.scrollTo({ top: 0, behavior: calm ? 'instant' : 'smooth' })
}

export function PhoneBar({
  kind,
  destinations,
  active,
}: {
  kind: 'app' | 'page' | 'none'
  destinations: readonly Destination[]
  active: DestinationId | null
}) {
  const today = useToday()
  const waiting = today.status === 'ready' ? today.waiting : 0
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const [asking, setAsking] = useState(false)

  useAppBar(kind === 'app' && active ? barContent(destinations, active, waiting) : null, (id) => {
    if (id === askId) return setAsking(true)
    const target = destinations.find((destination) => destination.id === id)
    if (!target) return
    if (target.to === pathname) toTop()
    else navigate(target.to)
  })

  return (
    <>
      {kind === 'page' && active ? (
        <>
          <div className="phn-veil" aria-hidden="true" />
          <nav className="phn-dock" aria-label={phoneMessages.bar}>
            <div className="phn-cap">
              {destinations.map(({ id, label, to, icon, iconOn }) => (
                <Link
                  key={id}
                  to={to}
                  className="phn-dst"
                  aria-current={id === active ? 'page' : undefined}
                  onClick={(event) => {
                    haptic('pick')
                    if (to !== pathname) return
                    event.preventDefault()
                    toTop()
                  }}
                >
                  <span className="phn-dst-icon">
                    <BarGlyph icon={id === active ? iconOn : icon} />
                    {id === 'today' && waiting > 0 ? (
                      <span className="phn-dst-count">
                        <span aria-hidden="true">{waiting > 99 ? '99+' : waiting}</span>
                        <span className="e-visually-hidden">{plural(waiting, phoneMessages.waiting)}</span>
                      </span>
                    ) : null}
                  </span>
                  <span>{label}</span>
                </Link>
              ))}
            </div>
            <button
              type="button"
              className="phn-cap phn-cap-ask"
              aria-label={phoneMessages.ask.label}
              aria-haspopup="dialog"
              onClick={() => {
                haptic('tap')
                setAsking(true)
              }}
            >
              <BarGlyph icon={barIcons.ask} />
            </button>
          </nav>
        </>
      ) : null}
      <AskSheet open={asking} onClose={() => setAsking(false)} />
    </>
  )
}
