import { localClock } from '../../../../src/admission/time.js'
import { interpolate } from '../../i18n/format.js'
import type { PhoneNotice } from '../../phone/frame.js'
import { messages } from './messages.js'
import type { MyDeskNotice } from './my-desk.js'
import { phoneOfficeMessages } from './phone-office-messages.js'
import { isRunning, whenLabel } from './room-agenda.js'
import type { RoomsNotice } from './use-rooms.js'

const t = phoneOfficeMessages.done
const deskText = messages.office.myDesk

export function roomsNoticeText({ message, done }: RoomsNotice, now: Date, timeZone: string): string {
  if (!done) return message
  const { act, booking, before } = done
  const room = booking.roomName
  const time = localClock(new Date(booking.endsAt), timeZone)
  if (act === 'released') return isRunning(booking, now) ? message : t.cancelled
  if (booking.answer !== 'accepted') return message
  if (act === 'booked') return isRunning(booking, now) ? interpolate(t.now, { room, time }) : message
  const sameStart = before?.startsAt === booking.startsAt
  if (sameStart && before.endsAt === booking.endsAt) return t.renamed
  if (sameStart && isRunning(booking, now)) return interpolate(t.longer, { room, time })
  return interpolate(t.changed, { when: whenLabel(booking, now, timeZone) })
}

export function deskPhoneNotice(
  { tone, message, undo, retry }: MyDeskNotice,
  choose: (deskId: string | null) => void,
): PhoneNotice {
  const follow = undo ?? retry
  return {
    tone: tone === 'success' ? 'ok' : 'risk',
    text: message,
    ...(follow
      ? {
          action: {
            label: undo ? deskText.done.undo : deskText.failed.retry,
            run: () => choose(follow.deskId),
          },
        }
      : {}),
  }
}
