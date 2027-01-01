import { type ReactNode, useState } from 'react'
import type { Level } from '../../../../src/reviews/performance/model.js'
import { formatCalendarDate, interpolate, type PluralForms, plural } from '../../i18n/format.js'
import { haptic } from '../../phone/app-bridge.js'
import { PhoneRow } from '../../phone/rows.js'
import { AiMark } from '../../ui/ai.js'
import { Bone } from '../../ui/bone.js'
import { Button } from '../../ui/button.js'
import { Dialog } from '../../ui/dialog.js'
import type { Evidence } from './performance-api.js'
import { performanceMessages } from './performance-messages.js'

const own = performanceMessages.phone
const reviewText = performanceMessages.review

export function ByAi({ children }: { children: ReactNode }) {
  return (
    <span className="rv-ai">
      <AiMark />
      {children}
    </span>
  )
}

export function EvidenceRows({ items }: { items: readonly Evidence[] }) {
  return (
    <ul className="phn-rows">
      {items.map(({ kind, at, label, quote }) => (
        <li key={`${kind}-${at}-${label}-${quote ?? ''}`}>
          <PhoneRow
            whole
            title={quote ? `“${quote}”` : label}
            detail={[
              quote ? label : performanceMessages.evidenceKind[kind],
              at ? formatCalendarDate(at.slice(0, 10)) : null,
            ]
              .filter(Boolean)
              .join(', ')}
          />
        </li>
      ))}
    </ul>
  )
}

export function EvidenceSheet({
  criterion,
  items,
  count = own.records,
  title = own.from,
}: {
  criterion: string
  items: readonly Evidence[]
  count?: PluralForms
  title?: string
}) {
  const [open, setOpen] = useState(false)
  if (items.length === 0) return null
  const label = plural(items.length, count)
  return (
    <>
      <Button
        variant="tertiary"
        className="phn-link"
        aria-label={`${label}: ${criterion}`}
        onClick={() => {
          haptic('tap')
          setOpen(true)
        }}
      >
        {label}
      </Button>
      <Dialog
        className="rv-records"
        open={open}
        onClose={() => setOpen(false)}
        title={interpolate(title, { criterion })}
      >
        <EvidenceRows items={items} />
      </Dialog>
    </>
  )
}

export type ReadCriterion = {
  key: string
  name: string
  level: Level | null
  text: string
  evidence: readonly Evidence[]
  notes?: readonly string[]
  more?: ReactNode
}

export const levelName = (level: Level | null) =>
  level ? performanceMessages.level[level] : performanceMessages.review.noLevel

export function ReadCriteria({ criteria }: { criteria: readonly ReadCriterion[] }) {
  return (
    <ol className="rv-criteria">
      {criteria.map(({ key, name, level, text, evidence, notes = [], more }) => (
        <li key={key}>
          <div className="rv-criterion">
            <h2>{name}</h2>
            <b>{levelName(level)}</b>
          </div>
          {text ? <p className="rv-said e-copyable">{text}</p> : null}
          {notes.map((note) => (
            <p key={note} className="rv-self-level">
              {note}
            </p>
          ))}
          {more}
          <EvidenceSheet criterion={name} items={evidence} />
        </li>
      ))}
    </ol>
  )
}

export function ReadClosing({ strongest, toDevelop }: { strongest: string; toDevelop: string }) {
  return (
    <dl className="rv-closing">
      {[
        { title: reviewText.strongest, text: strongest },
        { title: reviewText.toDevelop, text: toDevelop },
      ].map(({ title, text }) => (
        <div key={title}>
          <dt>{title}</dt>
          <dd className={text ? 'e-copyable' : 'is-empty'}>{text || reviewText.noText}</dd>
        </div>
      ))}
    </dl>
  )
}

export function ReadBones({ label }: { label: string }) {
  return (
    <div role="status" aria-live="polite" aria-busy="true">
      <span className="e-visually-hidden">{label}</span>
      <div className="phn-bones" aria-hidden="true">
        <p className="phn-summary">
          <Bone width="72%" height={13} />
        </p>
        <div className="rv-criteria">
          {['92%', '78%', '86%', '64%'].map((width) => (
            <div key={width} className="rv-bone">
              <Bone width="38%" height={15} />
              <Bone width={width} height={12} />
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
