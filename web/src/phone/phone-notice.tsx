import { type ReactNode, useCallback, useEffect, useState } from 'react'
import { StatusDot } from '../ui/status-dot.js'
import { type PhoneNotice, PhoneNoticeContext } from './frame.js'

export function noticeTime(notice: PhoneNotice): number {
  return notice.action ? 6_000 : 4_000
}

export function PhoneNoticeHost({ children }: { children: ReactNode }) {
  const [shown, setShown] = useState<{ notice: PhoneNotice; round: number } | null>(null)
  const show = useCallback(
    (notice: PhoneNotice) => setShown((current) => ({ notice, round: (current?.round ?? 0) + 1 })),
    [],
  )
  useEffect(() => {
    if (!shown) return
    const timer = setTimeout(() => setShown(null), noticeTime(shown.notice))
    return () => clearTimeout(timer)
  }, [shown])

  const action = shown?.notice.action
  return (
    <PhoneNoticeContext.Provider value={show}>
      {children}
      <div className="phn-notice-region" role="status">
        {shown ? (
          <div key={shown.round} className="phn-notice">
            <StatusDot status={shown.notice.tone} />
            <span className="phn-notice-text">{shown.notice.text}</span>
            {action ? (
              <button
                type="button"
                className="phn-notice-action"
                onClick={() => {
                  setShown(null)
                  action.run()
                }}
              >
                {action.label}
              </button>
            ) : null}
          </div>
        ) : null}
      </div>
    </PhoneNoticeContext.Provider>
  )
}
