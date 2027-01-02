import { Plus } from '@phosphor-icons/react'
import { useCallback, useState } from 'react'
import { useResource } from '../../api/use-resource.js'
import { interpolate } from '../../i18n/format.js'
import { haptic } from '../../phone/app-bridge.js'
import { BarSlot } from '../../phone/bar-slot.js'
import { usePhoneNotice } from '../../phone/frame.js'
import { GrowingField } from '../../phone/growing-field.js'
import { PhoneLoading } from '../../phone/loading.js'
import { PickField } from '../../phone/pick.js'
import { PhoneGroup, PhoneRow } from '../../phone/rows.js'
import { PhoneTrouble } from '../../phone/trouble.js'
import { useSession } from '../../session/session-context.js'
import { PageHeader } from '../../shell/page-header.js'
import { AiMark } from '../../ui/ai.js'
import { Bone } from '../../ui/bone.js'
import { Button } from '../../ui/button.js'
import { Dialog } from '../../ui/dialog.js'
import { HoldNote } from '../../ui/hold.js'
import { TrashIcon } from '../../ui/icons.js'
import { localToday } from '../people/format.js'
import {
  loadMemory,
  type Memory,
  type MemoryNote,
  type NoteKind,
  noteKinds,
  removeNote,
  restoreNote,
} from './api.js'
import { momentText, noteSource, useNewNote } from './memory-panel.js'
import { messages as t } from './messages.js'

const order: readonly NoteKind[] = ['preference', 'profile', 'history', 'moment']

function NewNoteForm({ personId, onAdded }: { personId: string; onAdded: (note: MemoryNote) => void }) {
  const { kind, setKind, text, setText, busy, error, submit } = useNewNote({
    personId,
    side: 'self',
    onAdded,
  })
  return (
    <form className="mm-new" noValidate onSubmit={submit}>
      <GrowingField
        label={t.phone.note}
        max={280}
        value={text}
        error={error ?? undefined}
        onChange={setText}
      />
      <PickField
        label={t.phone.kind}
        options={noteKinds.map((value) => ({ value, label: t.kinds[value] }))}
        value={kind}
        onChange={setKind}
      />
      <div className="phn-sheet-actions">
        <HoldNote />
        <Button type="submit" variant="primary" sends disabled={busy}>
          {busy ? t.adding : t.add}
        </Button>
      </div>
    </form>
  )
}

export function PhoneMemoryView({
  memory: { moment },
  notes,
  today,
  onRemove,
}: {
  memory: Memory
  notes: readonly MemoryNote[]
  today: string
  onRemove: (note: MemoryNote) => void
}) {
  const groups = order
    .map((kind) => ({
      kind,
      facts: kind === 'moment' ? moment : [],
      items: notes.filter((note) => note.kind === kind),
    }))
    .filter(({ facts, items }) => facts.length + items.length > 0)
  return (
    <>
      <p className="mm-intro">{t.lead}</p>
      {notes.length === 0 ? <p className="mm-intro">{t.empty.self}</p> : null}
      {groups.map(({ kind, facts, items }) => (
        <PhoneGroup key={kind} id={`mm-${kind}`} title={t.groups[kind]}>
          <ul className="phn-rows">
            {facts.map((fact) => (
              <li key={fact.kind}>
                <PhoneRow title={momentText(fact, today)} detail={t.from.record.self} whole />
              </li>
            ))}
            {items.map((note) => (
              <li key={note.id}>
                <PhoneRow
                  title={note.text}
                  detail={
                    <>
                      {note.source === 'agent' ? <AiMark className="mm-ai" /> : null}
                      {noteSource(note, 'self')}
                    </>
                  }
                  whole
                  aside={
                    <button
                      type="button"
                      className="mm-trash"
                      aria-label={interpolate(t.removeLabel.self, { text: note.text })}
                      onClick={() => onRemove(note)}
                    >
                      <TrashIcon weight="bold" aria-hidden="true" />
                    </button>
                  }
                />
              </li>
            ))}
          </ul>
        </PhoneGroup>
      ))}
      <PhoneGroup id="mm-out" title={t.never.title}>
        <ul className="mm-out">
          {t.never.items.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      </PhoneGroup>
    </>
  )
}

export function PhoneMemory({ memory }: { memory: Memory }) {
  const personId = memory.person.id
  const notify = usePhoneNotice()
  const [notes, setNotes] = useState(memory.notes)
  const [hidden, setHidden] = useState<ReadonlySet<string>>(new Set())
  const [writing, setWriting] = useState(false)
  const hide = (id: string) => setHidden((current) => new Set([...current, id]))
  const reveal = (id: string) => setHidden((current) => new Set([...current].filter((other) => other !== id)))
  const failed = (text: string) => {
    haptic('wrong')
    notify({ text, tone: 'risk' })
  }
  const restore = (note: MemoryNote) => {
    reveal(note.id)
    restoreNote(personId, note.id).then(
      (back) => setNotes((current) => current.map((item) => (item.id === note.id ? back : item))),
      () => {
        hide(note.id)
        failed(t.errors.failed)
      },
    )
  }
  const remove = (note: MemoryNote, onRemoved: () => void) => {
    haptic('tap')
    hide(note.id)
    removeNote(personId, note.id).then(onRemoved, () => {
      reveal(note.id)
      failed(t.errors.remove)
    })
  }
  return (
    <>
      <BarSlot>
        <button
          type="button"
          className="phn-glass"
          aria-label={t.phone.add}
          aria-haspopup="dialog"
          onClick={() => {
            haptic('tap')
            setWriting(true)
          }}
        >
          <Plus weight="bold" aria-hidden="true" />
        </button>
      </BarSlot>
      <PhoneMemoryView
        memory={memory}
        notes={notes.filter(({ id }) => !hidden.has(id))}
        today={localToday()}
        onRemove={(note) =>
          remove(note, () =>
            notify({
              text: t.removed.self,
              tone: 'ok',
              action: { label: t.undo, run: () => restore(note) },
            }),
          )
        }
      />
      <Dialog open={writing} onClose={() => setWriting(false)} title={t.phone.add}>
        <NewNoteForm
          personId={personId}
          onAdded={(note) => {
            haptic('done')
            setWriting(false)
            setNotes((current) => [note, ...current])
            notify({
              text: t.phone.added,
              tone: 'ok',
              action: { label: t.undo, run: () => remove(note, () => undefined) },
            })
          }}
        />
      </Dialog>
    </>
  )
}

function MemoryBones() {
  return (
    <div className="phn-bones" aria-hidden="true">
      <div className="phn-intro">
        <Bone width="96%" height={13} />
        <Bone width="84%" height={13} />
      </div>
      {['first', 'second'].map((group) => (
        <div key={group}>
          <div className="phn-group-title">
            <Bone width="108px" height={16} />
          </div>
          {['68%', '78%'].map((width) => (
            <div key={width} className="phn-row">
              <span className="phn-row-text">
                <Bone width={width} height={15} />
                <Bone width="52%" height={11} />
              </span>
            </div>
          ))}
        </div>
      ))}
    </div>
  )
}

export function PhoneMemoryPage() {
  const session = useSession()
  const load = useCallback((signal: AbortSignal) => loadMemory(session.person.id, session)(signal), [session])
  const resource = useResource(load)
  return (
    <>
      <PageHeader title={t.title} />
      {resource.status === 'ready' ? (
        <PhoneMemory memory={resource.data} />
      ) : resource.status === 'error' ? (
        <PhoneTrouble {...t.loadError} onRetry={() => resource.retry?.()} />
      ) : (
        <PhoneLoading label={t.loading}>
          <MemoryBones />
        </PhoneLoading>
      )}
    </>
  )
}
