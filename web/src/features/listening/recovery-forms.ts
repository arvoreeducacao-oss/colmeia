import { useState } from 'react'
import { interpolate } from '../../i18n/format.js'
import { ListeningRequestError, loadRecipients } from './api.js'
import { declineRecoveryRequest, loadRecovery, type Recovery } from './e2e-api.js'
import { listeningMessages } from './messages.js'
import { newRecoveryCode, registerRecoveryCode, returnAccess, WrongRecoveryCodeError } from './vault.js'

const text = listeningMessages.recovery
const setup = listeningMessages.recoverySetup

export const RECOVERY_CODE_LENGTH = 32

export const compactCode = (value: string) =>
  value
    .toUpperCase()
    .replace(/[^0-9A-Z]/g, '')
    .slice(0, RECOVERY_CODE_LENGTH)

export const codeGroups = (code: string) =>
  code.split('-').map((group, index) => ({ id: `group-${index}`, group }))

export const groupCode = (value: string) => compactCode(value).replace(/(.{4})(?=.)/g, '$1-')

export type RecoveryRequest = Recovery['requests'][number]

export type RequestProblem = 'codeEmpty' | 'codeInvalid' | 'codeWrong' | 'failed' | 'declineFailed'

export type RequestState =
  | { kind: 'idle' }
  | { kind: 'busy'; action: 'give' | 'decline' }
  | { kind: 'problem'; problem: RequestProblem }

export function requestErrorsOf(state: RequestState): { field: string | null; form: string | null } {
  if (state.kind !== 'problem') return { field: null, form: null }
  const message = text.card[state.problem]
  return state.problem === 'failed' || state.problem === 'declineFailed'
    ? { field: null, form: message }
    : { field: message, form: null }
}

export const requestName = (request: RecoveryRequest) => request.person?.name ?? text.unknownPerson

export const giveBackText = (name: string, recipientNames: readonly string[] | null) =>
  recipientNames && recipientNames.length > 0
    ? `${interpolate(text.dialog.text, { name })} ${interpolate(text.dialog.textNamed, { names: recipientNames.join(', ') })}`
    : interpolate(text.dialog.text, { name })

export function useRecoveryRequest(request: RecoveryRequest, onResolved: (message: string) => void) {
  const [code, setCode] = useState('')
  const [state, setState] = useState<RequestState>({ kind: 'idle' })
  const [confirming, setConfirming] = useState(false)
  const name = requestName(request)

  const attempt = () => {
    const compact = compactCode(code)
    if (compact.length === 0) return setState({ kind: 'problem', problem: 'codeEmpty' })
    if (compact.length !== RECOVERY_CODE_LENGTH) return setState({ kind: 'problem', problem: 'codeInvalid' })
    setState({ kind: 'idle' })
    setConfirming(true)
  }

  const give = async () => {
    setState({ kind: 'busy', action: 'give' })
    try {
      await returnAccess(request.id, compactCode(code))
      setCode('')
      setConfirming(false)
      onResolved(interpolate(text.done, { name }))
    } catch (error) {
      setConfirming(false)
      setState({
        kind: 'problem',
        problem: error instanceof WrongRecoveryCodeError ? 'codeWrong' : 'failed',
      })
    }
  }

  const decline = async () => {
    setState({ kind: 'busy', action: 'decline' })
    try {
      await declineRecoveryRequest(request.id)
      setCode('')
      onResolved(interpolate(text.declined, { name }))
    } catch {
      setState({ kind: 'problem', problem: 'declineFailed' })
    }
  }

  const type = (value: string) => {
    setCode(value)
    if (state.kind === 'problem') setState({ kind: 'idle' })
  }

  return { name, code, state, confirming, setConfirming, attempt, give, decline, type }
}

export const isForbidden = (resource: { status: string; error?: unknown }) =>
  resource.status === 'error' &&
  resource.error instanceof ListeningRequestError &&
  resource.error.status === 403

export const loadRecoveryPage = async (signal: AbortSignal) => {
  const [recovery, recipients] = await Promise.all([loadRecovery(), loadRecipients(signal).catch(() => null)])
  const names = recipients ? recipients.recipients.flatMap((person) => (person ? [person.name] : [])) : null
  return { recovery, names }
}

export const loadRecoverySetup = (_signal: AbortSignal) => loadRecovery()

export type SetupProblem = 'unchecked' | 'failed'

export const setupErrorOf = (problem: SetupProblem | null) =>
  problem === 'unchecked' ? setup.unchecked : problem === 'failed' ? setup.failed : null

export function saveCodeAsFile(code: string) {
  const blob = new Blob([`${setup.file.title}\n\n${code}\n\n${setup.file.note}\n`], { type: 'text/plain' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = 'listening-recovery-code.txt'
  link.click()
  URL.revokeObjectURL(url)
}

export function useRecoverySetup() {
  const [code] = useState(() => groupCode(newRecoveryCode()))
  const [confirmed, setConfirmed] = useState(false)
  const [problem, setProblem] = useState<SetupProblem | null>(null)
  const [busy, setBusy] = useState(false)
  const [finished, setFinished] = useState(false)
  const confirm = (value: boolean) => {
    setConfirmed(value)
    if (value) setProblem(null)
  }
  const finish = async (): Promise<boolean> => {
    if (!confirmed) {
      setProblem('unchecked')
      return false
    }
    setBusy(true)
    setProblem(null)
    try {
      await registerRecoveryCode(code)
      setFinished(true)
      return true
    } catch {
      setProblem('failed')
      return false
    } finally {
      setBusy(false)
    }
  }
  return { code, confirmed, confirm, problem, busy, finished, finish }
}
