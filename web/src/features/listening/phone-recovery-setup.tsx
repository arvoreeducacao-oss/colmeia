import { Check } from '@phosphor-icons/react'
import { haptic, inApp } from '../../phone/app-bridge.js'
import { PhoneEmpty } from '../../phone/empty.js'
import { PhoneLoading } from '../../phone/loading.js'
import { PhoneTrouble } from '../../phone/trouble.js'
import { Bone } from '../../ui/bone.js'
import { Button, ButtonLink } from '../../ui/button.js'
import { Checkbox } from '../../ui/checkbox.js'
import { CopyButton } from '../../ui/copy-button.js'
import { FieldNotes, useFieldIds } from '../../ui/field.js'
import { HoldNote } from '../../ui/hold.js'
import { LockKeyIcon } from '../../ui/icons.js'
import { useReloadable } from '../time/use-reloadable.js'
import type { Recovery } from './e2e-api.js'
import { inboxRoute } from './listening-routes.js'
import { listeningMessages } from './messages.js'
import {
  codeGroups,
  isForbidden,
  loadRecoverySetup,
  type SetupProblem,
  saveCodeAsFile,
  setupErrorOf,
  useRecoverySetup,
} from './recovery-forms.js'
import './phone-listening.css'

const text = listeningMessages.recoverySetup
const own = listeningMessages.phone.recovery

export function SetupView({
  code,
  replaces,
  confirmed,
  problem,
  busy,
  downloads,
  onConfirm,
  onFinish,
}: {
  code: string
  replaces: boolean
  confirmed: boolean
  problem: SetupProblem | null
  busy: boolean
  downloads: boolean
  onConfirm: (value: boolean) => void
  onFinish: () => void
}) {
  const error = setupErrorOf(problem)
  const ids = useFieldIds({ error })
  return (
    <div className="phn-form">
      <div className="lst-intro">
        <h2>{text.title}</h2>
        <p>{text.lead}</p>
      </div>
      <output className="lst-groups e-copyable" aria-label={text.codeLabel}>
        {codeGroups(code).map(({ id, group }) => (
          <span key={id}>{group}</span>
        ))}
      </output>
      <div className="lst-keep">
        <CopyButton
          value={code}
          label={text.copy}
          copiedLabel={text.copied}
          failedLabel={own.copyFailed}
          onCopied={() => haptic('pick')}
        />
        {downloads ? <Button onClick={() => saveCodeAsFile(code)}>{text.download}</Button> : null}
      </div>
      {replaces ? <p className="phn-form-note">{text.replaces}</p> : null}
      <div className="lst-check">
        <Checkbox checked={confirmed} onChange={onConfirm} aria-describedby={ids.describedBy}>
          {text.confirm}
        </Checkbox>
        <FieldNotes ids={ids} error={error} />
      </div>
      <div className="phn-send">
        <HoldNote />
        <Button variant="primary" sends disabled={busy} onClick={onFinish}>
          {busy ? text.finishing : text.finish}
        </Button>
      </div>
    </div>
  )
}

function Setup({ recovery }: { recovery: Recovery }) {
  const { code, confirmed, confirm, problem, busy, finished, finish } = useRecoverySetup()
  if (finished)
    return (
      <PhoneEmpty
        icon={Check}
        title={text.done.title}
        text={text.done.text}
        action={<ButtonLink to={inboxRoute}>{text.done.back}</ButtonLink>}
      />
    )
  return (
    <SetupView
      code={code}
      replaces={recovery.key !== null}
      confirmed={confirmed}
      problem={problem}
      busy={busy}
      downloads={!inApp()}
      onConfirm={confirm}
      onFinish={() => void finish().then((done) => haptic(done ? 'done' : 'wrong'))}
    />
  )
}

function SetupBones() {
  return (
    <PhoneLoading label={text.loading}>
      <div className="phn-bones phn-form" aria-hidden="true">
        <div className="lst-intro">
          <Bone width="264px" height={18} />
          <Bone width="100%" height={13} />
          <Bone width="72%" height={13} />
        </div>
        <Bone width="100%" height={88} />
        <Bone width="100%" height={46} />
      </div>
    </PhoneLoading>
  )
}

export function PhoneRecoverySetupPage() {
  const { resource, reload } = useReloadable(() => loadRecoverySetup)
  if (resource.status === 'loading') return <SetupBones />
  if (isForbidden(resource)) return <PhoneEmpty icon={LockKeyIcon} {...text.forbidden} />
  if (resource.status === 'error')
    return <PhoneTrouble {...listeningMessages.recovery.failure} onRetry={reload} />
  if (!resource.data.isHolder) return <PhoneEmpty icon={LockKeyIcon} {...text.forbidden} />
  return <Setup recovery={resource.data} />
}
