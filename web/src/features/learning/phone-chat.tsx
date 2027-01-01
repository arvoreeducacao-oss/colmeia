import { interpolate } from '../../i18n/format.js'
import type { ChatCard } from './api.js'
import { messages } from './messages.js'
import { phoneTracksMessages } from './phone-tracks-messages.js'
import { plainText, type RichMode, RichText, withKeys } from './rich-text.js'

export function PhoneChat({ card, mode }: { card: ChatCard; mode: RichMode }) {
  return (
    <article className="tk-chat">
      <p className="tk-chat-who">
        <b>
          <RichText value={card.contactName} mode={mode} />
        </b>
        {interpolate(phoneTracksMessages.onChannel, { channel: messages.lesson.card[card.channel] })}
        {card.contactDetail ? (
          <>
            {', '}
            <RichText value={card.contactDetail} mode={mode} />
          </>
        ) : null}
      </p>
      {card.notice ? (
        <p className="tk-chat-notice">
          <RichText value={card.notice} mode={mode} />
        </p>
      ) : null}
      <ol className="phn-thread">
        {withKeys(card.messages, (message) => plainText(message.text)).map(({ key, item: message }) => (
          <li key={key} className={message.from === 'me' ? 'phn-said is-mine' : 'phn-said'}>
            <span className="phn-bubble">
              <RichText value={message.text} mode={mode} />
            </span>
            {message.time ? <span className="tk-chat-time">{message.time}</span> : null}
          </li>
        ))}
      </ol>
    </article>
  )
}
