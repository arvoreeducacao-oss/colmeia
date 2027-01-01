import { interpolate, plural } from '../../i18n/format.js'
import type { Application, Interview, TimelineItem, TranscriptLine } from './api/schemas.js'
import { codingAttemptsPath } from './coding.js'
import { stageInSentence } from './format.js'
import { messages } from './messages.js'
import { trialCallsPath } from './sales-call.js'

const text = messages.application.phone
const decision = messages.stageDecision

export const seeParam = 'see'
export const parts = ['reading', 'recording', 'assessment', 'talk', 'history'] as const
export type Part = (typeof parts)[number]

const openingsPath = '/me/openings'

export const openingRoute = (openingId: string) => `${openingsPath}/${encodeURIComponent(openingId)}`

export const applicationRoute = (openingId: string, applicationId: string) =>
  `${openingRoute(openingId)}/applications/${encodeURIComponent(applicationId)}`

export const companyRoute = (openingId: string, applicationId: string) =>
  `/openings/${encodeURIComponent(openingId)}/applications/${encodeURIComponent(applicationId)}`

export function partRoute(
  page: string,
  see: Part,
  about: { interview?: string; at?: number | null } = {},
): string {
  const params = new URLSearchParams({ [seeParam]: see })
  if (about.interview) params.set('interview', about.interview)
  if (about.at !== undefined && about.at !== null) params.set('at', String(about.at))
  return `${page}?${params}`
}

export function partAt(params: URLSearchParams): {
  see: Part | null
  interview: string | null
  at: number | null
} {
  const at = Number(params.get('at') ?? Number.NaN)
  return {
    see: parts.find((part) => part === params.get(seeParam)) ?? null,
    interview: params.get('interview'),
    at: Number.isInteger(at) && at >= 0 ? at : null,
  }
}

const interviewsOf = (application: Application): Interview[] => application.evidence.interviews ?? []

export const canOpenRecording = (interview: Interview): boolean => interview.video || interview.transcript

export function newestRead(application: Application): Interview | null {
  return interviewsOf(application)
    .filter((interview) => interview.summary !== null)
    .reduce<Interview | null>(
      (newest, interview) =>
        newest === null || Date.parse(interview.startsAt) >= Date.parse(newest.startsAt) ? interview : newest,
      null,
    )
}

export function otherInterviews(application: Application): Interview[] {
  const newest = newestRead(application)
  return interviewsOf(application).filter((interview) => interview.id !== newest?.id)
}

export const metOf = (criteria: Interview['criteria']) => ({
  met: criteria.filter((criterion) => criterion.evidence === 'shown').length,
  total: criteria.length,
})

export function whoDecides(
  application: Application,
  interview: Interview,
  viewerId: string,
): 'leader' | 'people_team' | null {
  const current = application.steps.find((step) => step.status === 'current')
  if (current?.name !== interview.stage) return null
  if (application.stageDecision || application.allowedActions.length > 0) return 'leader'
  return application.opening.leader?.id === viewerId ? 'people_team' : null
}

export type Forward = {
  label: string
  ask: string
  action: string
  doubt: string | null
  done: string
  leads: boolean
  decisionId: string | null
}

export function forwardOf(application: Application, name: string, viewerId: string): Forward | null {
  const stage = application.stageDecision
  if (stage) {
    const withViewer = stage.nextLeader !== null && application.opening.leader?.id === viewerId
    const next = stage.nextLeader
      ? interpolate(decision.withLeader, { name: stage.nextLeader })
      : stageInSentence(stage.next)
    return {
      label: interpolate(decision.advance, { next: withViewer ? text.withMe : next }),
      ask: interpolate(text.forward.ask, { name, next: withViewer ? messages.mine.withYou : next }),
      done: interpolate(text.forward.done, { name, next: withViewer ? messages.mine.withYou : next }),
      action: text.forward.action,
      doubt: stage.suggestion === 'advance' ? null : `${messages.mine.suggestionShort[stage.suggestion]}.`,
      leads: stage.suggestion !== 'reject',
      decisionId: stage.id,
    }
  }
  if (!application.allowedActions.includes('approve_for_offer')) return null
  return {
    label: messages.application.approve,
    ask: interpolate(messages.application.confirmApprove, { name }),
    done: interpolate(text.forward.done, { name, next: text.offer }),
    action: text.forward.approve,
    doubt: null,
    leads: true,
    decisionId: null,
  }
}

export function refusalOf(application: Application, name: string): { label: string; ask: string } | null {
  const stage = application.stageDecision
  if (stage?.insider) return { label: decision.notMoving, ask: interpolate(text.reject.notMoving, { name }) }
  if (!stage && !application.allowedActions.includes('reject_with_feedback')) return null
  return {
    label: stage ? decision.reject : messages.application.reject,
    ask: interpolate(text.reject.ask, { name }),
  }
}

export function waitsInPeopleOps(application: Application, name: string): string[] {
  const asked = application.teamQuestions.filter((question) => question.answer === null).length
  const offer = application.contactOffer
  return [
    offer ? (offer.phone ? messages.contactOffer.title : messages.contactOffer.nameTitle) : null,
    asked > 0 ? interpolate(plural(asked, messages.application.teamQuestions.title), { name }) : null,
    application.waitingReply ? messages.application.talk.reply.hint : null,
  ].filter((line) => line !== null)
}

export function momentRoute(
  page: string,
  application: Application,
  target: TimelineItem['target'],
): string | null {
  if (!target) return null
  const { evidence, opening } = application
  if (target.tab === 'messages') return evidence.messages.length > 0 ? partRoute(page, 'talk') : null
  if (target.tab === 'assessment') return evidence.assessment ? partRoute(page, 'assessment') : null
  if (target.tab === 'interview') {
    const interview = interviewsOf(application).find(({ id }) => id === target.id)
    if (!interview) return null
    if (interview.summary !== null) return partRoute(page, 'reading', { interview: interview.id })
    return canOpenRecording(interview) ? partRoute(page, 'recording', { interview: interview.id }) : null
  }
  if (target.tab === 'trial') {
    if (evidence.calls.some(({ id }) => id === target.id))
      return trialCallsPath(opening.id, application.id, target.id ?? '', openingsPath)
    if ((evidence.coding ?? []).some(({ id }) => id === target.id))
      return codingAttemptsPath(opening.id, application.id, target.id ?? '', openingsPath)
  }
  return null
}

export function lineAt(lines: readonly TranscriptLine[], seconds: number): number {
  let found = 0
  lines.forEach((line, index) => {
    if (line.atSeconds <= seconds) found = index
  })
  return found
}
