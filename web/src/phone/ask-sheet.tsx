import { CaretRight } from '@phosphor-icons/react'
import type { ReactNode } from 'react'
import { Link } from 'react-router'
import type { Feature } from '../app/feature.js'
import type { AskEntry, AskTarget } from '../app/phone-entries.js'
import type { Session } from '../session/session.js'
import { useSession } from '../session/session-context.js'
import { Bone } from '../ui/bone.js'
import { Dialog } from '../ui/dialog.js'
import { ArrowSquareOutIcon } from '../ui/icons.js'
import { usePhoneFrame } from './frame.js'
import { phoneMessages } from './messages.js'

export function askEntriesOf(features: readonly Feature[], session: Session): AskEntry[] {
  return features
    .flatMap((feature) => feature.ask ?? [])
    .filter((entry) => entry.visible?.(session) ?? true)
    .toSorted((left, right) => left.order - right.order)
}

function AskText({ entry, detail }: { entry: AskEntry; detail: ReactNode }) {
  const Icon = entry.icon
  return (
    <>
      <Icon weight="bold" aria-hidden="true" />
      <span className="phn-row-text">
        <span className="phn-row-title">{entry.label}</span>
        {detail ? <span className="phn-row-detail">{detail}</span> : null}
      </span>
    </>
  )
}

export function AskRowView({
  entry,
  target,
  onGo,
}: {
  entry: AskEntry
  target: AskTarget | 'loading'
  onGo: () => void
}) {
  if (target === 'loading') {
    return (
      <li>
        <span className="phn-row" aria-busy="true">
          <AskText entry={entry} detail={<Bone width="62%" height={11} />} />
        </span>
      </li>
    )
  }
  if ('href' in target) {
    return (
      <li>
        <a className="phn-row" href={target.href} target="_blank" rel="noreferrer" onClick={onGo}>
          <AskText entry={entry} detail={target.detail} />
          <span className="e-visually-hidden">{phoneMessages.ask.newTab}</span>
          <ArrowSquareOutIcon className="phn-row-go" weight="bold" aria-hidden="true" />
        </a>
      </li>
    )
  }
  return (
    <li>
      <Link className="phn-row" to={target.to} onClick={onGo}>
        <AskText entry={entry} detail={target.detail} />
        <CaretRight className="phn-row-go" weight="bold" aria-hidden="true" />
      </Link>
    </li>
  )
}

function AskRow({ entry, onGo }: { entry: AskEntry; onGo: () => void }) {
  const target = entry.useTarget()
  return target ? <AskRowView entry={entry} target={target} onGo={onGo} /> : null
}

export function AskSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const session = useSession()
  const { features } = usePhoneFrame()
  return (
    <Dialog open={open} onClose={onClose} title={phoneMessages.ask.title} className="phn-ask">
      <ul className="phn-rows">
        {askEntriesOf(features, session).map((entry) => (
          <AskRow key={entry.id} entry={entry} onGo={onClose} />
        ))}
      </ul>
    </Dialog>
  )
}
