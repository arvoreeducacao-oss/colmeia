import { CaretRight } from '@phosphor-icons/react'
import { useState } from 'react'
import { haptic } from '../../phone/app-bridge.js'
import { Button } from '../../ui/button.js'
import { Dialog } from '../../ui/dialog.js'
import { LifebuoyIcon } from '../../ui/icons.js'
import type { Framing, LessonView, Question } from './api.js'
import { assistantMessages } from './assistant-messages.js'
import { followUps } from './feedback.js'
import { type Bubble, hintThread } from './hint-panel.js'
import { messages } from './messages.js'
import { plainText, RichText, withKeys } from './rich-text.js'

const t = messages.lesson.hint

export function HintThread({ thread }: { thread: readonly Bubble[] }) {
  return (
    <ol className="phn-thread" aria-live="polite">
      {withKeys(thread, (bubble) => `${bubble.from}:${plainText(bubble.text)}`).map(
        ({ key, item: bubble }, index) => (
          <li key={key} className={bubble.from === 'you' ? 'phn-said is-mine' : 'phn-said'}>
            {thread[index - 1]?.from === bubble.from ? null : (
              <span className="tk-said-by">{bubble.from === 'you' ? t.you : t.helper}</span>
            )}
            <span className="phn-bubble">
              <RichText value={bubble.text} mode={{ kind: 'hint' }} />
            </span>
          </li>
        ),
      )}
    </ol>
  )
}

export function PhoneHint({
  question,
  framing,
  contacts,
  onAskAgent,
}: {
  question: Question
  framing: Framing
  contacts: LessonView['contacts']
  onAskAgent?: () => void
}) {
  const [open, setOpen] = useState(false)
  const [asked, setAsked] = useState<string[]>([])
  const more = followUps(framing, contacts)
  const thread = [
    ...hintThread(question),
    ...asked.flatMap((ask): Bubble[] => {
      const item = more.find((entry) => entry.ask === ask)
      return item
        ? [
            { from: 'you', text: item.ask },
            { from: 'helper', text: item.reply },
          ]
        : []
    }),
  ]
  const remaining = more.filter((item) => !asked.includes(item.ask))
  return (
    <div className="tk-hint">
      <Button
        onClick={() => {
          haptic('tap')
          setOpen(true)
        }}
      >
        <LifebuoyIcon weight="bold" aria-hidden="true" />
        {t.open}
      </Button>
      <Dialog open={open} onClose={() => setOpen(false)} title={t.title}>
        <HintThread thread={thread} />
        {remaining.length > 0 || onAskAgent ? (
          <section className="tk-hint-more" aria-labelledby="tk-hint-more">
            <h3 id="tk-hint-more">{t.more}</h3>
            {remaining.map((item) => (
              <button
                key={item.ask}
                type="button"
                className="phn-menu-row"
                onClick={() => {
                  haptic('tap')
                  setAsked((current) => [...current, item.ask])
                }}
              >
                <span className="phn-cut">{item.ask}</span>
                <CaretRight className="phn-row-go" weight="bold" aria-hidden="true" />
              </button>
            ))}
            {onAskAgent ? (
              <button type="button" className="phn-menu-row" onClick={onAskAgent}>
                <span className="phn-cut">{assistantMessages.fromLesson}</span>
                <CaretRight className="phn-row-go" weight="bold" aria-hidden="true" />
              </button>
            ) : null}
          </section>
        ) : null}
      </Dialog>
    </div>
  )
}
