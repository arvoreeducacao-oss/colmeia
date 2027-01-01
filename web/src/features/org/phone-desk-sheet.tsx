import { CaretRight } from '@phosphor-icons/react'
import { Link } from 'react-router'
import { interpolate } from '../../i18n/format.js'
import { haptic } from '../../phone/app-bridge.js'
import { Avatar } from '../../ui/avatar.js'
import { Button } from '../../ui/button.js'
import { HoldNote } from '../../ui/hold.js'
import { messages } from './messages.js'
import { type DeskPlace, type DeskStatus, deskStatus, myDeskPlace, type OfficeViewer } from './my-desk.js'
import { phoneOfficeMessages } from './phone-office-messages.js'
import type { MyDesk } from './use-my-desk.js'

const text = messages.office.myDesk
const t = phoneOfficeMessages.desk

export function deskWhere({ floor, island }: Pick<DeskPlace, 'floor' | 'island'>): string {
  return island.label
    ? interpolate(t.place, { team: island.label, floor: floor.name })
    : interpolate(t.placeOnly, { floor: floor.name })
}

function stateOf(status: DeskStatus, place: string): string {
  if (status.kind === 'reserved') return interpolate(t.reserved, { note: status.note, place })
  return interpolate(t[status.kind], { place })
}

function hintOf(status: DeskStatus, leaving: string | undefined, present: boolean): string | null {
  if (status.kind === 'reserved') return text.card.reservedHint
  if (status.kind === 'arriving') return text.card.arrivingHint
  if (status.kind !== 'free') return null
  if (!present) return text.notPresent
  return leaving ? interpolate(text.card.moveHint, { label: leaving }) : null
}

export function DeskSheet({
  place,
  viewer,
  desk,
  onShow,
  onDone,
}: {
  place: DeskPlace
  viewer: OfficeViewer
  desk: MyDesk
  onShow: () => void
  onDone: () => void
}) {
  const status = deskStatus(place.desk, viewer.person.id)
  const mine = myDeskPlace(desk.map, viewer.person.id)
  const busy = desk.pending !== null
  const choose = (deskId: string | null) => {
    if (busy) return
    haptic('tap')
    desk.choose(deskId)
    onDone()
  }
  const hint = hintOf(status, mine?.desk.label, viewer.present)
  return (
    <>
      <p className="phn-sheet-text">{[stateOf(status, deskWhere(place)), hint].filter(Boolean).join(' ')}</p>
      {status.kind === 'taken' ? (
        <>
          <div className="phn-rows with-photos pho-bleed">
            <Link className="phn-row" to={`/people/${status.person.id}`}>
              <Avatar name={status.person.name} personId={status.person.id} />
              <span className="phn-row-text">
                <span className="phn-row-title">{status.person.name}</span>
                {status.person.teamName ? (
                  <span className="phn-row-detail">
                    <span className="phn-cut">{status.person.teamName}</span>
                  </span>
                ) : null}
              </span>
              <CaretRight className="phn-row-go" weight="bold" aria-hidden="true" />
            </Link>
          </div>
          <p className="phn-sheet-text">{text.card.takenHint}</p>
        </>
      ) : null}
      <div className="phn-sheet-actions">
        <HoldNote />
        {status.kind === 'free' && viewer.present ? (
          <Button variant="primary" sends aria-disabled={busy} onClick={() => choose(place.desk.id)}>
            {text.card.take}
          </Button>
        ) : (
          <Button variant={status.kind === 'mine' ? 'primary' : 'default'} onClick={onShow}>
            {phoneOfficeMessages.show}
          </Button>
        )}
        {status.kind === 'mine' && viewer.present ? (
          <Button sends aria-disabled={busy} onClick={() => choose(null)}>
            {text.card.leave}
          </Button>
        ) : null}
      </div>
    </>
  )
}
