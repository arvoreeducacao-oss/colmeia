import { useCallback, useEffect, useState } from 'react'
import { useSearchParams } from 'react-router'
import { ApiError } from '../../api/fetch-json.js'
import { useMaybeSession } from '../../session/session-context.js'
import { prefersReducedMotion } from '../../ui/ai.js'
import type { DraftListener, IntakeAnswer } from './api/client.js'
import type { IntakeQuestion, OpeningDraft, RequestedOpening } from './api/schemas.js'
import { messages } from './messages.js'
import {
  draftSteps,
  failureOf,
  openQuestions,
  type RequestFailure,
  readSteps,
} from './opening-request-model.js'
import { useRecruiting } from './recruiting-context.js'

const text = messages.openingRequest

export type Work = {
  label: string
  doneLabel: string
  startedAt: number | null
  seconds: number | null
  steps: string[]
}

export type Phase = 'compose' | 'reading' | 'asking' | 'answering' | 'drafting' | 'revealing' | 'ready'

export function useOpeningRequest(back: string) {
  const { client } = useRecruiting()
  const session = useMaybeSession()
  const approves = session?.roles.some((role) => role === 'people_team' || role === 'admin') ?? false
  const [value, setValue] = useState('')
  const [phase, setPhase] = useState<Phase>('compose')
  const [opening, setOpening] = useState<RequestedOpening | null>(null)
  const [failure, setFailure] = useState<RequestFailure | null>(null)
  const [work, setWork] = useState<Work | null>(null)
  const [preview, setPreview] = useState<{ questionId: string; value: string } | null>(null)
  const [flashed, setFlashed] = useState<string | null>(null)
  const [toast, setToast] = useState(false)
  const [pieces, setPieces] = useState<Partial<OpeningDraft>>({})
  const [aboutDone, setAboutDone] = useState(false)
  const onDraft: DraftListener = (piece) => setPieces((before) => ({ ...before, [piece.field]: piece.value }))
  const pending = opening ? openQuestions(opening) : []
  const current = phase === 'asking' || phase === 'answering' ? (pending[0] ?? null) : null
  const total = opening?.questions.length ?? 0

  const [resumed, setResumed] = useState(false)
  const [search] = useSearchParams()
  const resumeId = search.get('opening')
  const inTeam = back === '/me/openings'
  const [outside, setOutside] = useState(false)
  useEffect(() => {
    if (!resumeId) return
    let live = true
    client.getRequestedOpening(resumeId, inTeam ? 'team' : 'all').then(
      (found) => {
        if (!live || found.status !== 'intake') return
        setResumed(true)
        setOpening(found)
        setPhase('asking')
      },
      (error: unknown) => {
        if (live && inTeam && error instanceof ApiError && error.status === 404) setOutside(true)
      },
    )
    return () => {
      live = false
    }
  }, [client, resumeId, inTeam])

  useEffect(() => {
    if (phase !== 'revealing' || !aboutDone || !opening?.draft) return
    setPhase('ready')
    setToast(true)
  }, [phase, aboutDone, opening])

  useEffect(() => {
    if (!toast) return
    const id = setTimeout(() => setToast(false), 4000)
    return () => clearTimeout(id)
  }, [toast])

  const aboutShown = useCallback(() => setAboutDone(true), [])

  const startWork = (label: string, doneLabel: string, steps: string[]) =>
    setWork({ label, doneLabel, startedAt: Date.now(), seconds: null, steps })

  const finishWork = (steps: string[]) =>
    setWork((before) =>
      before
        ? {
            ...before,
            seconds: Math.max(1, Math.round((Date.now() - (before.startedAt ?? Date.now())) / 1000)),
            startedAt: null,
            steps: [...before.steps, ...steps],
          }
        : before,
    )

  const landed = (next: RequestedOpening) => {
    setOpening(next)
    if (next.draft) {
      finishWork(draftSteps(next))
      setPhase('revealing')
    } else setPhase('asking')
  }

  const send = () => {
    setFailure(null)
    setPhase('reading')
    startWork(text.work.reading, text.work.read, [])
    client.requestOpening(value.trim(), onDraft).then(
      (next) => {
        finishWork(next.draft ? [...readSteps(next), ...draftSteps(next)] : readSteps(next))
        setOpening(next)
        setPhase(next.draft ? 'revealing' : 'asking')
      },
      (error: unknown) => {
        setWork(null)
        setPhase('compose')
        setFailure(failureOf(error))
      },
    )
  }

  const answer = (question: IntakeQuestion, reply: string) => {
    if (!opening) return
    const last = pending.length === 1
    const payload: IntakeAnswer[] = [{ questionId: question.id, answer: reply }]
    setPreview(null)
    setFailure(null)
    setPhase('answering')
    const local: RequestedOpening = { ...opening, answers: [...opening.answers, payload[0] as IntakeAnswer] }
    const wait = prefersReducedMotion() ? 0 : 260
    setTimeout(() => {
      setOpening(local)
      setFlashed(question.id)
      if (last) startWork(text.work.drafting, text.work.drafted, work?.steps ?? [])
      client.answerIntake(opening.id, payload, onDraft).then(landed, (error: unknown) => {
        setOpening(opening)
        setPhase('asking')
        setFailure(failureOf(error))
      })
    }, wait)
  }

  const reset = () => {
    setValue('')
    setOpening(null)
    setWork(null)
    setFailure(null)
    setPreview(null)
    setFlashed(null)
    setPieces({})
    setAboutDone(false)
    setResumed(false)
    setPhase('compose')
  }

  return {
    value,
    setValue,
    phase,
    opening,
    pieces,
    pending,
    current,
    total,
    work,
    failure,
    preview,
    setPreview,
    flashed,
    toast,
    resumed,
    approves,
    elsewhere: outside && approves ? (resumeId ?? '') : null,
    sent: phase !== 'compose',
    send,
    answer,
    reset,
    aboutShown,
  }
}
