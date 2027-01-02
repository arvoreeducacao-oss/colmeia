import { type ReactNode, useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import {
  type Declaration,
  disabilityAnswers,
  emptyDeclaration,
  genderIdentities,
  isEmptyDeclaration,
  raceColors,
} from '../../../../src/profile/declaration.js'
import type { EducationEntry } from '../../../../src/profile/education.js'
import type { PayView } from '../../../../src/profile/pay.js'
import type { Personal } from '../../../../src/profile/personal.js'
import type { Profile } from '../../../../src/profile/profile.js'
import { useResource } from '../../api/use-resource.js'
import { formatCalendarDate, interpolate } from '../../i18n/format.js'
import { haptic } from '../../phone/app-bridge.js'
import { usePhoneNotice } from '../../phone/frame.js'
import { HelpSheet } from '../../phone/help-sheet.js'
import { PickField } from '../../phone/pick.js'
import { PhoneGroup, PhoneRow } from '../../phone/rows.js'
import { PhoneTrouble } from '../../phone/trouble.js'
import type { Session } from '../../session/session.js'
import { useSession } from '../../session/session-context.js'
import { messages as shellMessages } from '../../shell/messages.js'
import { PageHeader } from '../../shell/page-header.js'
import { AlertDialog } from '../../ui/alert-dialog.js'
import { Avatar } from '../../ui/avatar.js'
import { Button } from '../../ui/button.js'
import { EyeIcon, EyeSlashIcon, PencilSimpleIcon } from '../../ui/icons.js'
import { StatusDot } from '../../ui/status-dot.js'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../../ui/tabs.js'
import { editsPositions } from '../positions/api.js'
import { useDeclaration } from './declaration-section.js'
import { educationTitle, educationWhen } from './education-section.js'
import { formatMoney, formatPercent, localToday } from './format.js'
import { loadPerson } from './load.js'
import { messages } from './messages.js'
import { contactRoute, educationOf, educationRoute, ownDataMessages } from './own-data.js'
import { type PersonTab, stateTone, statusChips, tabsOf } from './person-page.js'
import { fieldValue } from './personal-tab.js'
import { About, Journey, MemberBones, PartGroup } from './phone-person.js'
import { loadDeclaration, loadPay, loadPersonal, saveDeclaration } from './records-api.js'
import { messages as recordsMessages } from './records-messages.js'

const text = messages.person
const t = ownDataMessages

function Hero({ profile }: { profile: Profile }) {
  const { person } = profile
  const tone = stateTone(profile)
  return (
    <div className="mbr-hero">
      <Avatar name={person.name} personId={person.id} size="lg" />
      <div>
        <p className="md-name">{person.name}</p>
        {person.positionTitle ? <p className="phn-own-position">{person.positionTitle}</p> : null}
        {tone ? (
          <p className="mbr-state">
            <StatusDot status={tone} />
            {statusChips(profile)[0]}
          </p>
        ) : null}
      </div>
    </div>
  )
}

const changedOn = (at: string) => formatCalendarDate(localToday(new Date(at)), 'long')

const shortLabels: Partial<Record<string, string>> = t.fields

export function Contact({ fields }: { fields: Personal['fields'] }) {
  return (
    <dl className="mbr-facts e-copyable">
      {fields.map((field) => (
        <div key={field.field}>
          <dt>{shortLabels[field.field] ?? text.fields[field.field]}</dt>
          <dd>
            {fieldValue(field) ?? <span className="e-muted">{text.notInformed}</span>}
            {field.changedAt ? (
              <small>
                {interpolate(recordsMessages.contact.changed, { date: changedOn(field.changedAt) })}
              </small>
            ) : null}
          </dd>
        </div>
      ))}
    </dl>
  )
}

export function Education({ entries, canEdit }: { entries: readonly EducationEntry[]; canEdit: boolean }) {
  const copy = recordsMessages.education
  return (
    <PhoneGroup
      id="md-education"
      title={copy.title}
      aside={
        <>
          <HelpSheet label={text.whoSees} text={copy.whoSees} />
          {canEdit ? (
            <Link className="md-act" to={educationRoute}>
              {copy.add}
            </Link>
          ) : null}
        </>
      }
    >
      {entries.length === 0 ? <p className="mbr-none">{copy.empty}</p> : null}
      <ul className="phn-rows">
        {entries.map((entry) => {
          const name = educationTitle(entry)
          const when = educationWhen(entry)
          const detail = entry.institution ? `${entry.institution}, ${when.toLowerCase()}` : when
          return (
            <li key={entry.id}>
              {canEdit ? (
                <Link
                  className="phn-row"
                  to={educationOf(entry.id)}
                  aria-label={interpolate(copy.editLabel, { name })}
                >
                  <span className="phn-row-text is-whole">
                    <span className="phn-row-title">{name}</span>
                    <span className="phn-row-detail">{detail}</span>
                  </span>
                  <PencilSimpleIcon className="md-pencil" weight="bold" aria-hidden="true" />
                </Link>
              ) : (
                <PhoneRow whole title={name} detail={detail} />
              )}
            </li>
          )
        })}
      </ul>
    </PhoneGroup>
  )
}

export function Answers({
  answers,
  save,
}: {
  answers: Declaration
  save: (answers: Declaration) => Promise<void>
}) {
  const copy = recordsMessages.declaration
  const form = useDeclaration({ answers, save })
  const { stored, draft, set, store, same, busy, failed, asking, setAsking, notice } = form
  const notify = usePhoneNotice()
  useEffect(() => {
    if (!notice) return
    haptic('done')
    notify({ text: notice, tone: 'ok' })
  }, [notice, notify])
  return (
    <form
      className="phn-form md-answers"
      onSubmit={(event) => {
        event.preventDefault()
        if (!busy && !same) void store(draft, copy.saved)
      }}
    >
      <PickField
        label={copy.raceColor}
        placeholder={copy.placeholder}
        value={draft.raceColor}
        options={raceColors.map((value) => ({ value, label: copy.raceColors[value] }))}
        onChange={(raceColor) => set({ raceColor })}
      />
      <PickField
        label={copy.genderIdentity}
        placeholder={copy.placeholder}
        value={draft.genderIdentity}
        options={genderIdentities.map((value) => ({ value, label: copy.genderIdentities[value] }))}
        onChange={(genderIdentity) => set({ genderIdentity })}
      />
      <PickField
        label={copy.disability}
        placeholder={copy.placeholder}
        value={draft.disability}
        options={disabilityAnswers.map((value) => ({ value, label: copy.disabilityAnswers[value] }))}
        onChange={(disability) => set({ disability })}
      />
      {failed && !asking ? (
        <p className="e-field-error" role="alert">
          {recordsMessages.failed}
        </p>
      ) : null}
      <div className="md-answers-actions">
        <Button type="submit" variant="primary" sends disabled={busy || same}>
          {copy.save}
        </Button>
        {isEmptyDeclaration(stored) ? null : (
          <Button sends disabled={busy} onClick={() => setAsking(true)}>
            {copy.erase}
          </Button>
        )}
      </div>
      <AlertDialog
        open={asking}
        onOpenChange={setAsking}
        title={copy.confirmErase.title}
        text={copy.confirmErase.text}
        confirmLabel={copy.confirmErase.confirm}
        cancelLabel={recordsMessages.cancel}
        tone="danger"
        busy={busy}
        error={failed ? recordsMessages.failed : null}
        onConfirm={() => void store(emptyDeclaration, copy.erased)}
      />
    </form>
  )
}

function AnswersGroup({ personId, session }: { personId: string; session: Session }) {
  const copy = recordsMessages.declaration
  const resource = useResource(useMemo(() => loadDeclaration(personId, session), [personId, session]))
  return (
    <PartGroup id="md-declaration" title={copy.title} failed={copy.error.title} rows={3} resource={resource}>
      {(answers) => (
        <>
          <p className="mbr-none">{copy.lead}</p>
          <Answers answers={answers} save={(next) => saveDeclaration(personId, session, next)} />
        </>
      )}
    </PartGroup>
  )
}

function PersonalPart({ personId, session, self }: { personId: string; session: Session; self: boolean }) {
  const copy = recordsMessages.contact
  const resource = useResource(
    useMemo(() => loadPersonal(personId, session), [personId, session]),
    { live: true },
  )
  return (
    <>
      <PartGroup
        id="md-contact"
        title={copy.title}
        failed={copy.error.title}
        rows={3}
        resource={resource}
        aside={(data) => (
          <>
            <HelpSheet label={text.whoSees} text={copy.whoSees} />
            {data?.canEditContact ? (
              <Link className="md-act" to={contactRoute}>
                {copy.edit}
              </Link>
            ) : null}
          </>
        )}
      >
        {(data) => <Contact fields={data.fields} />}
      </PartGroup>
      {resource.status === 'ready' ? (
        <Education entries={resource.data.education} canEdit={resource.data.canEditEducation} />
      ) : null}
      {self ? <AnswersGroup personId={personId} session={session} /> : null}
    </>
  )
}

function Amount({ shown, amount }: { shown: boolean; amount: string }) {
  if (shown) return formatMoney(amount)
  return (
    <>
      <span aria-hidden="true">{t.pay.mask}</span>
      <span className="e-visually-hidden">{t.pay.masked}</span>
    </>
  )
}

type Page = Pick<Document, 'visibilityState' | 'addEventListener' | 'removeEventListener'>

export function hideWhenAway(page: Page, hide: () => void): () => void {
  const leave = () => {
    if (page.visibilityState === 'hidden') hide()
  }
  page.addEventListener('visibilitychange', leave)
  return () => page.removeEventListener('visibilitychange', leave)
}

export function PayContent({
  pay,
  shown,
  onShow,
}: {
  pay: PayView
  shown: boolean
  onShow: (shown: boolean) => void
}) {
  const copy = recordsMessages.pay
  const Icon = shown ? EyeSlashIcon : EyeIcon
  return (
    <>
      <PhoneGroup
        id="md-pay"
        title={copy.current}
        aside={<HelpSheet label={text.whoSees} text={copy.whoSees} />}
      >
        {pay.current ? (
          <div className="md-pay">
            <div>
              <p className="md-amount">
                <Amount shown={shown} amount={pay.current.amount} />
              </p>
              {pay.current.effectiveDate ? (
                <p className="phn-form-note">
                  {interpolate(t.pay.since, { date: formatCalendarDate(pay.current.effectiveDate, 'long') })}
                </p>
              ) : null}
            </div>
            <Button
              onClick={() => {
                haptic('tap')
                onShow(!shown)
              }}
            >
              <Icon weight="bold" aria-hidden="true" />
              {shown ? t.pay.hide : t.pay.show}
            </Button>
          </div>
        ) : (
          <p className="mbr-none">{copy.empty}</p>
        )}
      </PhoneGroup>
      {pay.entries.length > 0 ? (
        <PhoneGroup id="md-pay-history" title={copy.title}>
          <ul className="phn-rows">
            {pay.entries.map(({ id, amount, effectiveDate, reason, change }) => (
              <li key={id}>
                <div className="phn-row">
                  <span className="phn-row-text">
                    <span className="phn-row-title">
                      <Amount shown={shown} amount={amount} />
                    </span>
                    <span className="phn-row-detail">
                      {[
                        effectiveDate ? formatCalendarDate(effectiveDate, 'long') : copy.noDate,
                        reason ? copy.reasons[reason].toLowerCase() : null,
                      ]
                        .filter(Boolean)
                        .join(', ')}
                    </span>
                  </span>
                  {shown && change !== null ? (
                    <span className="md-change">{formatPercent(change)}</span>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        </PhoneGroup>
      ) : null}
    </>
  )
}

function PayPart({ personId, session }: { personId: string; session: Session }) {
  const copy = recordsMessages.pay
  const [shown, setShown] = useState(false)
  useEffect(() => hideWhenAway(document, () => setShown(false)), [])
  const resource = useResource(
    useMemo(() => loadPay(personId, session), [personId, session]),
    { live: true },
  )
  if (resource.status === 'ready') return <PayContent pay={resource.data} shown={shown} onShow={setShown} />
  return (
    <PartGroup id="md-pay" title={copy.current} failed={copy.error.title} rows={3} resource={resource}>
      {() => null}
    </PartGroup>
  )
}

export function OwnDataView({
  profile,
  session,
  today,
  tab,
  onTab,
}: {
  profile: Profile
  session: Session
  today: string
  tab: PersonTab
  onTab: (tab: PersonTab) => void
}) {
  const { person, readable } = profile
  const tabs = tabsOf(profile)
  const parts: Record<PersonTab, ReactNode> = {
    summary: (
      <>
        <About profile={profile} today={today} />
        {editsPositions(session) ? (
          <ul className="phn-rows md-more">
            <li>
              <PhoneRow title={shellMessages.seeInPeopleOps} to={`/people/${person.id}`} />
            </li>
          </ul>
        ) : null}
      </>
    ),
    journey: <Journey profile={profile} session={session} mine />,
    data: <PersonalPart personId={person.id} session={session} self={readable.includes('self_declared')} />,
    pay: <PayPart personId={person.id} session={session} />,
  }
  return (
    <>
      <Hero profile={profile} />
      <Tabs
        className="mbr-tabs"
        value={tabs.includes(tab) ? tab : 'summary'}
        onValueChange={(next) => onTab(next as PersonTab)}
      >
        <TabsList aria-label={t.tabs.label}>
          {tabs.map((item) => (
            <TabsTrigger key={item} value={item}>
              {t.tabs[item]}
            </TabsTrigger>
          ))}
        </TabsList>
        {tabs.map((item) => (
          <TabsContent key={item} value={item}>
            {parts[item]}
          </TabsContent>
        ))}
      </Tabs>
    </>
  )
}

const tabNames = ['summary', 'journey', 'data', 'pay'] as const satisfies readonly PersonTab[]

export function PhoneOwnDataPage() {
  const session = useSession()
  const [params, setParams] = useSearchParams()
  const profile = useResource(
    useCallback((signal: AbortSignal) => loadPerson(session.person.id, session, signal), [session]),
    { live: true },
  )
  return (
    <>
      <PageHeader title={text.mine} />
      {profile.status === 'loading' ? <MemberBones /> : null}
      {profile.status === 'error' ? <PhoneTrouble {...text.error} onRetry={() => profile.retry?.()} /> : null}
      {profile.status === 'ready' ? (
        <OwnDataView
          profile={profile.data}
          session={session}
          today={localToday()}
          tab={tabNames.find((item) => item === params.get('tab')) ?? 'summary'}
          onTab={(next) => {
            haptic('pick')
            setParams(next === 'summary' ? {} : { tab: next }, { replace: true })
          }}
        />
      ) : null}
    </>
  )
}
