import { useEffect, useState } from 'react'
import { UnlockError } from '../../../../src/e2e/index.js'
import { interpolate, plural } from '../../i18n/format.js'
import type { PersonBrief } from './api.js'
import { cancelRecoveryRequest, type KeyStatus, type Recovery } from './e2e-api.js'
import { listeningMessages } from './messages.js'
import {
  createPasskeyFailure,
  deviceLabel,
  PasskeyCancelledError,
  PasskeyUnavailableError,
  passkeysAvailable,
} from './passkey.js'
import {
  askForRecovery,
  type DevicePasskey,
  KeyMismatchError,
  type NewKey,
  prepareKeyWithPhrase,
  prepareKeyWithPin,
  registerDevicePasskey,
  registerNewKey,
  shareGrants,
  unlockKey,
  unlockWayOf,
} from './vault.js'
import type { VaultSession } from './vault-session.js'

const text = listeningMessages.vault

export const PIN_LENGTH = 6

export const digitsOnly = (value: string) => value.replace(/\D/g, '').slice(0, PIN_LENGTH)

export type UnlockWay = 'pin' | 'phrase'

export type UnlockProblem = 'wrong' | 'empty' | 'cancelled' | 'unavailable' | 'mismatch' | 'failed'

export function unlockProblemOf(error: unknown): UnlockProblem {
  if (error instanceof KeyMismatchError) return 'mismatch'
  if (error instanceof UnlockError) return 'wrong'
  if (error instanceof PasskeyCancelledError) return 'cancelled'
  if (error instanceof PasskeyUnavailableError) return 'unavailable'
  return 'failed'
}

export function unlockErrorsOf(
  problem: UnlockProblem | null,
  way: UnlockWay,
): { field: string | null; form: string | null } {
  const pin = way === 'pin'
  switch (problem) {
    case 'wrong':
      return { field: pin ? text.unlock.wrongPin : text.unlock.wrongPhrase, form: null }
    case 'empty':
      return { field: pin ? text.unlock.empty : text.unlock.emptyPhrase, form: null }
    case 'cancelled':
    case 'unavailable':
    case 'failed':
      return { field: null, form: text.unlock[problem] }
    default:
      return { field: null, form: null }
  }
}

export function useShared(session: VaultSession): number {
  const [shared, setShared] = useState(0)
  useEffect(() => {
    let current = true
    shareGrants(session).then(
      (count) => {
        if (current) setShared(count)
      },
      () => undefined,
    )
    return () => {
      current = false
    }
  }, [session])
  return shared
}

export function useUnlock(status: KeyStatus) {
  const way: UnlockWay = unlockWayOf(status) ?? 'pin'
  const [secret, setSecret] = useState('')
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<UnlockProblem | null>(null)
  const submit = async () => {
    if (!secret.trim()) {
      setProblem('empty')
      return
    }
    setBusy(true)
    setProblem(null)
    try {
      await unlockKey(status, way === 'pin' ? { pin: secret } : { phrase: secret })
      setSecret('')
    } catch (error) {
      setProblem(unlockProblemOf(error))
    } finally {
      setBusy(false)
    }
  }
  const type = (value: string) => {
    setSecret(value)
    if (problem === 'empty' || problem === 'wrong') setProblem(null)
  }
  return { way, secret, busy, problem, submit, type }
}

export type SetupPhase = 'device' | 'pin' | 'unsupported' | 'phrase'

export type SetupProblem =
  | 'cancelled'
  | 'failed'
  | 'pinShort'
  | 'pinMismatch'
  | 'phraseShort'
  | 'phraseMismatch'
  | 'deviceFailed'
  | null

export type SetupPurpose = 'create' | 'recover'

function setupProblemText(problem: SetupProblem, recover: boolean): string | null {
  if (!problem) return null
  if (problem === 'failed') return recover ? text.recover.failed : text.setup.failed
  return problem === 'cancelled' ? text.setup.deviceCancelled : text.setup[problem]
}

export function useKeySetup({
  purpose,
  holder,
  person,
  onDone,
}: {
  purpose: SetupPurpose
  holder: PersonBrief | null
  person: { id: string; name: string }
  onDone: () => void
}) {
  const [phase, setPhase] = useState<SetupPhase>(passkeysAvailable() ? 'device' : 'unsupported')
  const [passkey, setPasskey] = useState<DevicePasskey | null>(null)
  const [first, setFirst] = useState('')
  const [second, setSecond] = useState('')
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<SetupProblem>(null)
  const [copied, setCopied] = useState<'done' | 'failed' | null>(null)
  const recover = purpose === 'recover'
  const device = deviceLabel(globalThis.navigator?.userAgent ?? '')

  const registerDevice = async () => {
    setBusy(true)
    setProblem(null)
    try {
      setPasskey(await registerDevicePasskey(person))
      setPhase('pin')
    } catch (error) {
      if (error instanceof PasskeyUnavailableError) setPhase('unsupported')
      else setProblem(createPasskeyFailure(error))
    } finally {
      setBusy(false)
    }
  }

  const finish = async (prepare: () => Promise<NewKey>) => {
    setBusy(true)
    setProblem(null)
    try {
      const key = await prepare()
      if (recover) await askForRecovery(key, device)
      else await registerNewKey(key)
      setFirst('')
      setSecond('')
      onDone()
    } catch {
      setProblem('failed')
    } finally {
      setBusy(false)
    }
  }

  const submitPin = () => {
    if (first.length !== PIN_LENGTH) return setProblem('pinShort')
    if (first !== second) return setProblem('pinMismatch')
    if (passkey) void finish(() => prepareKeyWithPin(passkey, first))
  }

  const submitPhrase = () => {
    const words = first.trim().split(/\s+/).filter(Boolean).length
    if (words < 5 && Array.from(first.trim()).length < 24) return setProblem('phraseShort')
    if (first.trim().toLowerCase() !== second.trim().toLowerCase()) return setProblem('phraseMismatch')
    void finish(() => prepareKeyWithPhrase(first))
  }

  const copyAddress = async () => {
    try {
      await navigator.clipboard.writeText(globalThis.location.href)
      setCopied('done')
    } catch {
      setCopied('failed')
    }
  }

  const typing = (set: (value: string) => void) => (value: string) => {
    set(value)
    setProblem(null)
  }

  return {
    phase,
    first,
    second,
    busy,
    problem,
    copied,
    device,
    problemText: setupProblemText(problem, recover),
    title: recover ? text.recover.title : text.setup.title,
    lead: !recover
      ? text.setup.lead
      : holder
        ? interpolate(text.recover.lead, { name: holder.name })
        : text.recover.leadNoName,
    submitLabel:
      recover && holder ? interpolate(text.recover.submit, { name: holder.name }) : text.setup.create,
    busyLabel: recover ? text.recover.submitting : text.setup.creating,
    typeFirst: typing(setFirst),
    typeSecond: typing(setSecond),
    registerDevice,
    submitPin,
    submitPhrase,
    copyAddress,
    startPhrase: () => {
      setProblem(null)
      setFirst('')
      setSecond('')
      setPhase('phrase')
    },
    leavePhrase: () => setPhase('unsupported'),
  }
}

export const holderNoticeOf = (holder: PersonBrief | null, ready: boolean) => {
  if (!holder) return text.setup.noHolderNotice
  return interpolate(ready ? text.setup.holderNotice : text.setup.holderPendingNotice, { name: holder.name })
}

export const holderAsideOf = (holder: PersonBrief | null, ready: boolean) => {
  if (!holder) return text.setup.asideNoHolder
  return interpolate(ready ? text.setup.asideHolder : text.setup.asideHolderPending, { name: holder.name })
}

export function holderWorkOf(recovery: Recovery | null) {
  if (!recovery?.isHolder) return null
  const waiting = recovery.requests.length
  if (waiting > 0)
    return { waits: true, text: plural(waiting, text.holderNotice.requests), action: text.holderNotice.open }
  if (recovery.key) return null
  return { waits: false, text: text.holderNotice.noCode, action: text.holderNotice.generate }
}

export function useCancelRecovery(requestId: string | undefined, onChanged: () => void) {
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const cancel = async () => {
    if (!requestId) return
    setBusy(true)
    setFailed(false)
    try {
      await cancelRecoveryRequest(requestId)
      onChanged()
    } catch {
      setFailed(true)
    } finally {
      setBusy(false)
    }
  }
  return { busy, failed, cancel }
}
