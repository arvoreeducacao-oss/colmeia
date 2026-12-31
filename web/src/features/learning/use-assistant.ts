import { useState } from 'react'
import { ApiError } from '../../api/fetch-json.js'
import { type AssistantAnswer, askAssistant } from './assistant-api.js'
import { assistantMessages } from './assistant-messages.js'

export type AssistantTurn =
  { id: number; from: 'you'; text: string } | { id: number; from: 'agent'; answer: AssistantAnswer }

export const longestQuestion = 8000

const failure = (error: unknown): AssistantAnswer => ({
  reply:
    error instanceof ApiError && error.status === 429 ? assistantMessages.tooMany : assistantMessages.failed,
  verdict: null,
  signals: [],
  reported: false,
})

export function useAssistant(onAnswer?: (answer: AssistantAnswer) => void) {
  const [turns, setTurns] = useState<AssistantTurn[]>([])
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)

  const ask = (raw: string) => {
    const question = raw.trim()
    if (!question || busy) return
    setBusy(true)
    setText('')
    setTurns((current) => [...current, { id: current.length, from: 'you', text: question }])
    askAssistant(question)
      .catch(failure)
      .then((answer) => {
        setTurns((current) => [...current, { id: current.length, from: 'agent', answer }])
        onAnswer?.(answer)
      })
      .finally(() => setBusy(false))
  }

  return { turns, text, setText, busy, ask }
}
