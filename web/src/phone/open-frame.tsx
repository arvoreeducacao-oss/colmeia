import { CaretLeft, X } from '@phosphor-icons/react'
import { type ReactNode, useLayoutEffect } from 'react'
import { ScrollRestoration } from 'react-router'
import { useOffline } from '../api/network.js'
import { messages } from '../shell/messages.js'
import { pageTitle } from '../shell/page-header.js'
import { HoldContext } from '../ui/hold.js'
import { haptic } from './app-bridge.js'
import { useKeyboardOpen, usePhoneDocument } from './document-frame.js'
import { phoneMessages } from './messages.js'
import { OfflineBand } from './offline.js'
import { PhoneNoticeHost } from './phone-notice.js'

export function OpenFrame({
  title,
  closes = false,
  onBack,
  children,
}: {
  title: string
  closes?: boolean
  onBack: () => void
  children: ReactNode
}) {
  const offline = useOffline()
  usePhoneDocument('none')
  useKeyboardOpen()
  useLayoutEffect(() => {
    document.title = pageTitle(phoneMessages.accountPage.title)
  }, [])
  const Icon = closes ? X : CaretLeft
  return (
    <PhoneNoticeHost>
      <div className="phn" data-place="inner" data-bar="none">
        <a className="skip-link" href="#content">
          {messages.skipToContent}
        </a>
        <div className="phn-status" aria-hidden="true" />
        <OfflineBand />
        <header className="phn-bar">
          <button
            type="button"
            className="phn-glass"
            aria-label={closes ? phoneMessages.close : phoneMessages.back}
            onClick={() => {
              haptic('tap')
              onBack()
            }}
          >
            <Icon weight="bold" aria-hidden="true" />
          </button>
          <h2 className="phn-bar-title">{title}</h2>
        </header>
        <main id="content" className="main phn-main" tabIndex={-1}>
          <HoldContext.Provider value={offline ? phoneMessages.offline.hold : null}>
            {children}
          </HoldContext.Provider>
        </main>
        <ScrollRestoration />
      </div>
    </PhoneNoticeHost>
  )
}
