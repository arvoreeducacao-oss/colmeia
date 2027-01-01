import { Check } from '@phosphor-icons/react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router'
import { useResource } from '../../api/use-resource.js'
import { interpolate, plural } from '../../i18n/format.js'
import { haptic } from '../../phone/app-bridge.js'
import { usePhoneNotice } from '../../phone/frame.js'
import { useGoBack } from '../../phone/go-back.js'
import { PhoneTrouble } from '../../phone/trouble.js'
import { useSession } from '../../session/session-context.js'
import { PageHeader } from '../../shell/page-header.js'
import { AlertDialog } from '../../ui/alert-dialog.js'
import { Avatar } from '../../ui/avatar.js'
import { Button } from '../../ui/button.js'
import { Checkbox } from '../../ui/checkbox.js'
import { SearchField } from '../../ui/search-field.js'
import { plain } from '../careers/format.js'
import { loadMyTeam } from './load.js'
import { messages } from './messages.js'
import { togglePick } from './my-team-page.js'
import { phoneTeamMessages } from './phone-messages.js'
import { FormBones } from './phone-team-form.js'
import { presentMembers } from './phone-team-state.js'
import { MAX_OFFBOARDINGS, OffboardingFields, outcomeLines, useOffboarding } from './team-offboarding.js'
import { teamRoute } from './team-routes.js'

const text = messages.myTeam.offboard
const t = phoneTeamMessages.offboard

const searchFrom = 9

type Option = { id: string; name: string }

export function PhoneOffboardingForm({
  people,
  chosenId,
  onSent,
}: {
  people: readonly Option[]
  chosenId?: string | null
  onSent: (text: string) => void
}) {
  const [chosen, setChosen] = useState<string[]>(() =>
    people.flatMap(({ id }) => (id === chosenId ? [id] : [])),
  )
  const [search, setSearch] = useState('')
  const [asking, setAsking] = useState(false)
  const [partial, setPartial] = useState<string[]>([])
  const form = useRef<HTMLFormElement>(null)
  const [tries, setTries] = useState(0)
  const names = Object.fromEntries(people.map(({ id, name }) => [id, name]))
  const request = useOffboarding({
    chosen,
    names,
    onDone: (outcome) => {
      setAsking(false)
      const lines = outcomeLines(outcome)
      if (outcome.failedIds.length === 0) return onSent(lines.join(' '))
      haptic('wrong')
      setChosen(outcome.failedIds)
      setPartial(lines)
    },
  })
  const count = chosen.length
  useEffect(() => {
    if (tries === 0) return
    form.current?.querySelector('[aria-invalid="true"]')?.scrollIntoView({ block: 'center' })
  }, [tries])
  const shown = people.filter(({ name }) => plain(name).includes(plain(search.trim())))
  return (
    <form
      ref={form}
      className="phn-form tm-offboard"
      noValidate
      onSubmit={(event) => {
        event.preventDefault()
        if (count === 0) return
        setPartial([])
        if (request.check()) return setAsking(true)
        haptic('wrong')
        setTries((current) => current + 1)
      }}
    >
      <fieldset className="tm-picks">
        <legend className="phn-group-title">{text.pick}</legend>
        {people.length >= searchFrom ? (
          <SearchField value={search} onChange={setSearch} label={t.search} />
        ) : null}
        <ul className="phn-rows with-photos">
          {shown.map(({ id, name }) => {
            const picked = chosen.includes(id)
            return (
              <li key={id}>
                <Checkbox
                  look="plain"
                  className="phn-row"
                  checked={picked}
                  disabled={!picked && count >= MAX_OFFBOARDINGS}
                  onChange={() => {
                    haptic('pick')
                    setChosen((current) => togglePick(current, id))
                  }}
                >
                  <Avatar name={name} personId={id} />
                  <span className="phn-row-text">
                    <span className="phn-row-title">{name}</span>
                  </span>
                  <span className={picked ? 'e-check is-on' : 'e-check'} aria-hidden="true">
                    <span className="e-check-box">{picked ? <Check weight="bold" /> : null}</span>
                  </span>
                </Checkbox>
              </li>
            )
          })}
        </ul>
        {shown.length === 0 ? (
          <p className="tm-none">{interpolate(t.noMatch, { text: search.trim() })}</p>
        ) : null}
      </fieldset>
      <OffboardingFields request={request} onPage />
      <p className="phn-form-note">{t.note}</p>
      <div className="phn-send">
        {partial.length > 0 ? (
          <div className="tm-partial" role="alert">
            {partial.map((line, index) => (
              <p key={line} className={index === partial.length - 1 ? 'e-field-error' : undefined}>
                {line}
              </p>
            ))}
          </div>
        ) : null}
        <p className="tm-count" aria-live="polite">
          {count === 0 ? t.none : plural(count, text.chosen)}
        </p>
        <Button type="submit" variant="primary" sends disabled={count === 0}>
          {text.request}
        </Button>
      </div>
      <AlertDialog
        open={asking}
        onOpenChange={(next) => {
          setAsking(next)
          if (!next) request.forgive()
        }}
        title={plural(count, text.dialog.title)}
        text={text.dialog.text}
        confirmLabel={plural(count, text.dialog.confirm)}
        cancelLabel={text.dialog.cancel}
        busy={request.busy}
        error={request.error}
        onConfirm={() => void request.send()}
      >
        <ul className="mt-offboard-names">
          {chosen.map((id) => (
            <li key={id}>{names[id]}</li>
          ))}
        </ul>
      </AlertDialog>
    </form>
  )
}

export function PhoneOffboardingPage() {
  const session = useSession()
  const notify = usePhoneNotice()
  const goBack = useGoBack(teamRoute)
  const load = useCallback((signal: AbortSignal) => loadMyTeam(session, signal), [session])
  const team = useResource(load)
  const [params] = useSearchParams()
  return (
    <>
      <PageHeader title={text.start} />
      {team.status === 'loading' ? <FormBones loading={phoneTeamMessages.change.loading} /> : null}
      {team.status === 'error' ? (
        <PhoneTrouble {...messages.myTeam.error} onRetry={() => team.retry?.()} />
      ) : null}
      {team.status === 'ready' ? (
        <PhoneOffboardingForm
          people={presentMembers(team.data)}
          chosenId={params.get('person')}
          onSent={(sent) => {
            haptic('done')
            notify({ text: sent, tone: 'ok' })
            goBack()
          }}
        />
      ) : null}
    </>
  )
}
