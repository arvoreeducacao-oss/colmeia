import { useMemo, useState } from 'react'
import { Navigate, useSearchParams } from 'react-router'
import type { ContactInput } from '../../../../src/profile/contact.js'
import {
  type EducationEntry,
  type EducationInput,
  educationLevels,
  educationStatuses,
  needsCourse,
} from '../../../../src/profile/education.js'
import type { Personal } from '../../../../src/profile/personal.js'
import { useResource } from '../../api/use-resource.js'
import { haptic } from '../../phone/app-bridge.js'
import { usePhoneNotice } from '../../phone/frame.js'
import { useGoBack } from '../../phone/go-back.js'
import { GrowingField } from '../../phone/growing-field.js'
import { LineField } from '../../phone/line-field.js'
import { PickField } from '../../phone/pick.js'
import { PhoneTrouble } from '../../phone/trouble.js'
import { useSession } from '../../session/session-context.js'
import { PageHeader } from '../../shell/page-header.js'
import { AlertDialog } from '../../ui/alert-dialog.js'
import { Button } from '../../ui/button.js'
import { DatePicker } from '../../ui/date-picker.js'
import { useContactForm } from './contact-form.js'
import { useEducationForm, yearLabels } from './education-section.js'
import { messages } from './messages.js'
import { ownDataMessages, ownTabRoute } from './own-data.js'
import { FormBones } from './phone-team-form.js'
import { loadPersonal, removeEducation, saveContact, saveEducation } from './records-api.js'
import { messages as recordsMessages } from './records-messages.js'

const labels = messages.person.fields
const t = ownDataMessages

function useSaved() {
  const notify = usePhoneNotice()
  const goBack = useGoBack(ownTabRoute('data'))
  return (saved: string) => {
    haptic('done')
    notify({ text: saved, tone: 'ok' })
    goBack()
  }
}

const Problem = ({ text }: { text: string | null }) =>
  text ? (
    <p className="e-field-error" role="alert">
      {text}
    </p>
  ) : null

export function PhoneContactForm({
  fields,
  save,
  onClose,
  onSaved,
  today,
}: {
  fields: Personal['fields']
  save: (input: ContactInput) => Promise<void>
  onClose: () => void
  onSaved: () => void
  today?: string
}) {
  const text = recordsMessages.contact
  const form = useContactForm({ fields, save, onClose, onSaved, today })
  const { draft, set, problems, problem, busy, submit } = form
  return (
    <form
      className="phn-form"
      noValidate
      onSubmit={(event) => {
        event.preventDefault()
        if (!busy) void submit()
      }}
    >
      <LineField
        label={labels.phone}
        inputMode="tel"
        maxLength={40}
        value={draft.phone}
        error={problems.phone}
        onChange={(phone) => set({ phone })}
      />
      <DatePicker
        label={labels.birth_date}
        value={draft.birth_date || null}
        max={form.today}
        error={problems.birth_date}
        onChange={(birthDate) => set({ birth_date: birthDate ?? '' })}
      />
      <GrowingField
        label={labels.address}
        max={300}
        value={draft.address}
        error={problems.address}
        note={<span className="e-field-hint">{text.addressHint}</span>}
        onChange={(address) => set({ address })}
      />
      <LineField
        label={labels.emergency_contact}
        hint={text.emergencyHint}
        maxLength={200}
        value={draft.emergency_contact}
        error={problems.emergency_contact}
        onChange={(contact) => set({ emergency_contact: contact })}
      />
      <div className="phn-send">
        <Problem text={problem} />
        <Button type="submit" variant="primary" sends disabled={busy}>
          {text.save}
        </Button>
      </div>
    </form>
  )
}

function usePersonal() {
  const session = useSession()
  const personId = session.person.id
  const resource = useResource(useMemo(() => loadPersonal(personId, session), [personId, session]))
  return { session, personId, resource }
}

export function PhoneContactPage() {
  const text = recordsMessages.contact
  const { session, personId, resource } = usePersonal()
  const goBack = useGoBack(ownTabRoute('data'))
  const saved = useSaved()
  if (resource.status === 'ready' && !resource.data.canEditContact)
    return <Navigate replace to={ownTabRoute('data')} />
  return (
    <>
      <PageHeader title={text.title} />
      {resource.status === 'loading' ? <FormBones loading={text.loading} /> : null}
      {resource.status === 'error' ? (
        <PhoneTrouble {...text.error} onRetry={() => resource.retry?.()} />
      ) : null}
      {resource.status === 'ready' ? (
        <PhoneContactForm
          fields={resource.data.fields}
          save={(input) => saveContact(personId, session, input)}
          onClose={goBack}
          onSaved={() => saved(t.contactSaved)}
        />
      ) : null}
    </>
  )
}

export function PhoneEducationForm({
  entry,
  save,
  onSaved,
  remove,
  onRemoved,
}: {
  entry: EducationEntry | null
  save: (input: EducationInput) => Promise<void>
  onSaved: () => void
  remove: () => Promise<void>
  onRemoved: () => void
}) {
  const text = recordsMessages.education
  const form = useEducationForm({ entry, save, onClose: onSaved })
  const { draft, set, problems, problem, busy, submit } = form
  const [removal, setRemoval] = useState<'asking' | 'busy' | 'failed' | null>(null)
  return (
    <form
      className="phn-form"
      noValidate
      onSubmit={(event) => {
        event.preventDefault()
        if (!busy) void submit()
      }}
    >
      <PickField
        label={text.level}
        placeholder={text.levelPlaceholder}
        value={draft.level}
        error={problems.level}
        options={educationLevels.map((level) => ({ value: level, label: text.levels[level] }))}
        onChange={(level) => set({ level })}
      />
      {draft.level && needsCourse(draft.level) ? (
        <LineField
          label={text.course}
          maxLength={160}
          value={draft.course}
          error={problems.course}
          onChange={(course) => set({ course })}
        />
      ) : null}
      <LineField
        label={text.institution}
        hint={text.institutionHint}
        maxLength={160}
        value={draft.institution}
        onChange={(institution) => set({ institution })}
      />
      <PickField
        label={text.status}
        value={draft.status}
        options={educationStatuses.map((status) => ({ value: status, label: text.statuses[status] }))}
        onChange={(status) => set({ status })}
      />
      <LineField
        label={yearLabels[draft.status]}
        hint={text.endYearHint}
        inputMode="numeric"
        maxLength={4}
        value={draft.endYear}
        error={problems.endYear}
        onChange={(endYear) => set({ endYear })}
      />
      <div className="phn-send md-send">
        <Problem text={problem} />
        <Button type="submit" variant="primary" sends disabled={busy}>
          {text.save}
        </Button>
        {entry ? (
          <Button sends disabled={busy} onClick={() => setRemoval('asking')}>
            {t.education.remove}
          </Button>
        ) : null}
      </div>
      <AlertDialog
        open={removal !== null}
        onOpenChange={(open) => setRemoval(open ? 'asking' : null)}
        title={text.confirmRemove.title}
        text={text.confirmRemove.text}
        confirmLabel={recordsMessages.remove}
        cancelLabel={recordsMessages.cancel}
        tone="danger"
        busy={removal === 'busy'}
        error={removal === 'failed' ? recordsMessages.failed : null}
        onConfirm={() => {
          setRemoval('busy')
          remove().then(onRemoved, () => setRemoval('failed'))
        }}
      />
    </form>
  )
}

export function PhoneEducationPage() {
  const text = recordsMessages.education
  const entryId = useSearchParams()[0].get('entry')
  const { session, personId, resource } = usePersonal()
  const saved = useSaved()
  const entry =
    resource.status === 'ready' ? (resource.data.education.find(({ id }) => id === entryId) ?? null) : null
  if (resource.status === 'ready' && (!resource.data.canEditEducation || (entryId && !entry)))
    return <Navigate replace to={ownTabRoute('data')} />
  return (
    <>
      <PageHeader title={entryId ? text.editTitle : text.addTitle} />
      {resource.status === 'loading' ? <FormBones loading={t.education.loading} /> : null}
      {resource.status === 'error' ? (
        <PhoneTrouble {...recordsMessages.contact.error} onRetry={() => resource.retry?.()} />
      ) : null}
      {resource.status === 'ready' ? (
        <PhoneEducationForm
          entry={entry}
          save={(input) => saveEducation(personId, session, input, entry?.id)}
          onSaved={() => saved(t.education.saved)}
          remove={() => (entry ? removeEducation(personId, session, entry.id) : Promise.resolve())}
          onRemoved={() => saved(t.education.removed)}
        />
      ) : null}
    </>
  )
}
