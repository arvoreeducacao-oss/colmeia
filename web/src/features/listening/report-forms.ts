import { useEffect, useState } from 'react'
import { fromBase64Url, type HolderKey, sealFor } from '../../../../src/e2e/index.js'
import { formatCalendarDate, interpolate } from '../../i18n/format.js'
import { loadPeople } from '../people/load.js'
import {
  addInvolved,
  ListeningRequestError,
  loadPeopleChoices,
  loadReport,
  type PersonBrief,
  type ReportDetail,
  type ReportOpening,
  removeInvolved,
  replyToReport,
  setReportStatus,
} from './api.js'
import { sendSealedReply } from './e2e-api.js'
import { listeningMessages } from './messages.js'
import { type Opened, openReport, type Piece } from './report-open.js'
import type { VaultSession } from './vault-session.js'
import { dayOf, situationOf } from './view.js'

const text = listeningMessages.report
const inbox = listeningMessages.inbox
const vault = listeningMessages.vault

export const detailSituation = (report: ReportDetail) =>
  situationOf({ status: report.status, lastMessageFrom: report.messages.at(-1)?.author ?? null })

export function situationHintOf(report: ReportDetail): string {
  const situation = detailSituation(report)
  return situation === 'closed' && report.closedAt
    ? interpolate(text.situationHint.closed, { date: formatCalendarDate(dayOf(report.closedAt)) })
    : text.situationHint[situation]
}

export function reporterLabel(report: ReportDetail, name: string | null): string {
  const known = report.reporter?.name ?? name
  if (known) return interpolate(text.identifiedBy, { name: known })
  return report.identified ? inbox.reporter.identified : inbox.reporter.anonymous
}

export const pieceNote = (piece: Exclude<Piece, { kind: 'text' }>) =>
  piece.kind === 'locked'
    ? vault.gate.lockedPiece
    : piece.kind === 'unshared'
      ? vault.gate.notShared
      : vault.gate.cannotOpen

const holderKeysOf = (report: ReportDetail): HolderKey[] => {
  const holders = report.holders
  if (!holders) return []
  return [
    ...holders.recipients.map((item) => ({
      kind: 'recipient' as const,
      id: item.keyId,
      publicKey: fromBase64Url(item.publicKey),
    })),
    ...(holders.recovery
      ? [
          {
            kind: 'recovery' as const,
            id: holders.recovery.id,
            publicKey: fromBase64Url(holders.recovery.publicKey),
          },
        ]
      : []),
    ...(holders.reporter
      ? [
          {
            kind: 'reporter' as const,
            id: holders.reporter.id,
            publicKey: fromBase64Url(holders.reporter.publicKey),
          },
        ]
      : []),
  ]
}

export const repliesAreSealed = (report: ReportDetail) => (report.holders?.recipients.length ?? 0) > 0

async function sendSealed(
  report: ReportDetail,
  reply: string,
  reporterId: string | null,
): Promise<ReportDetail> {
  const id = crypto.randomUUID()
  const sealed = await sealFor(reply, { kind: 'message', id, field: 'text' }, holderKeysOf(report))
  await sendSealedReply(report.id, {
    id,
    sealed: sealed.ciphertext,
    envelopes: sealed.envelopes,
    ...(reporterId ? { reporterPersonId: reporterId } : {}),
  })
  return loadReport(report.id)(new AbortController().signal)
}

type ReplyState = 'idle' | 'busy' | 'empty' | 'failed' | 'forbidden' | 'stale' | 'noKey'

const replyProblem = (state: ReplyState): string | null => {
  if (state === 'empty' || state === 'failed' || state === 'forbidden') return text.reply[state]
  if (state === 'stale') return vault.gate.staleHolders
  return state === 'noKey' ? vault.gate.noKey : null
}

export const replyHint = (report: ReportDetail): string => {
  const hint: string = report.identified ? text.reply.identified : text.reply.anonymous
  return report.status === 'closed' ? `${hint} ${text.reply.closed}` : hint
}

export function useReply({
  report,
  session,
  reporterId,
  onSent,
  onStale,
}: {
  report: ReportDetail
  session: VaultSession | null
  reporterId: string | null
  onSent: (report: ReportDetail) => void
  onStale?: () => void
}) {
  const [state, setState] = useState<ReplyState>('idle')
  const sealed = repliesAreSealed(report)
  const send = async (reply: string) => {
    if (!reply.trim()) {
      setState('empty')
      return
    }
    setState('busy')
    try {
      const saved = sealed
        ? await sendSealed(report, reply.trim(), reporterId)
        : await replyToReport(report.id, reply.trim())
      setState('idle')
      onSent(saved)
    } catch (error) {
      if (error instanceof ListeningRequestError && error.status === 409) {
        setState(error.code === 'no_key' ? 'noKey' : 'stale')
        if (error.code !== 'no_key') onStale?.()
        return
      }
      setState(error instanceof ListeningRequestError && error.status === 403 ? 'forbidden' : 'failed')
    }
  }
  return {
    send,
    busy: state === 'busy',
    empty: state === 'empty',
    problem: replyProblem(state),
    locked: sealed && !session,
    typed: () => {
      if (state === 'empty') setState('idle')
    },
  }
}

export type NextStatus = 'in_review' | 'closed'

export function useSituation(reportId: string, onSaved: (report: ReportDetail) => void) {
  const [state, setState] = useState<'idle' | 'busy' | 'failed'>('idle')
  const change = async (status: NextStatus): Promise<boolean> => {
    setState('busy')
    try {
      onSaved(await setReportStatus(reportId, status))
      setState('idle')
      return true
    } catch {
      setState('failed')
      return false
    }
  }
  return { busy: state === 'busy', failed: state === 'failed', change }
}

type InvolvedProblem = 'add' | 'remove' | 'forbidden' | null

const involvedProblemText = (problem: InvolvedProblem): string | null => {
  const t = listeningMessages.involved
  if (problem === 'add') return t.addFailed
  if (problem === 'remove') return t.removeFailed
  return problem === 'forbidden' ? t.forbidden : null
}

export function useInvolved(reportId: string, initial: readonly PersonBrief[]) {
  const [involved, setInvolved] = useState<readonly PersonBrief[]>(initial)
  const [choices, setChoices] = useState<readonly PersonBrief[]>([])
  const [problem, setProblem] = useState<InvolvedProblem>(null)
  useEffect(() => {
    const controller = new AbortController()
    loadPeopleChoices(controller.signal).then(setChoices, () => undefined)
    return () => controller.abort()
  }, [])
  const save = async (
    change: typeof addInvolved | typeof removeInvolved,
    personId: string,
    fallback: 'add' | 'remove',
  ): Promise<boolean> => {
    setProblem(null)
    try {
      setInvolved((await change(reportId, personId)).involved)
      return true
    } catch (error) {
      setProblem(error instanceof ListeningRequestError && error.status === 403 ? 'forbidden' : fallback)
      return false
    }
  }
  const taken = new Set(involved.map((person) => person.id))
  return {
    involved,
    choices: choices.filter((person) => !taken.has(person.id)),
    problem: involvedProblemText(problem),
    add: (personId: string) => save(addInvolved, personId, 'add'),
    remove: (personId: string) => save(removeInvolved, personId, 'remove'),
  }
}

export type OpeningGroup = { key: string; name: string; times: number; lastAt: string }

export type ContextSearchEntry = { key: string; who: string; about: string; at: string }

const isSearch = (opening: ReportOpening) => opening.allowed && opening.about !== null

export function groupOpenings(openings: readonly ReportOpening[]) {
  const groups = new Map<string, OpeningGroup>()
  for (const opening of openings.filter((row) => row.allowed && !isSearch(row))) {
    const key = opening.person?.id ?? 'unknown'
    const group = groups.get(key)
    if (group) {
      group.times += 1
      if (opening.at > group.lastAt) group.lastAt = opening.at
    } else {
      groups.set(key, { key, name: opening.person?.name ?? text.unknownPerson, times: 1, lastAt: opening.at })
    }
  }
  return {
    readers: [...groups.values()].sort((a, b) => b.lastAt.localeCompare(a.lastAt)),
    refused: openings.filter((row) => !row.allowed).sort((a, b) => b.at.localeCompare(a.at)),
    searches: openings
      .filter(isSearch)
      .map(
        (opening, index): ContextSearchEntry => ({
          key: `${opening.person?.id ?? 'unknown'}-${opening.about?.id ?? index}-${opening.at}-${index}`,
          who: opening.person?.name ?? text.unknownPerson,
          about: opening.about?.name ?? text.unknownPerson,
          at: opening.at,
        }),
      )
      .sort((a, b) => b.at.localeCompare(a.at)),
  }
}

export function useOpened(report: ReportDetail | null, session: VaultSession | null): Opened | null {
  const [opened, setOpened] = useState<Opened | null>(null)
  useEffect(() => {
    if (!report) return
    let current = true
    openReport(report, session).then((value) => {
      if (current) setOpened(value)
    })
    return () => {
      current = false
    }
  }, [report, session])
  return report ? opened : null
}

export function useReporterName(reporterId: string | null): string | null {
  const [name, setName] = useState<string | null>(null)
  useEffect(() => {
    if (!reporterId) return
    const controller = new AbortController()
    loadPeople(controller.signal).then(
      (people) => setName(people.rows.find((row) => row.id === reporterId)?.name ?? null),
      () => undefined,
    )
    return () => controller.abort()
  }, [reporterId])
  return reporterId ? name : null
}
