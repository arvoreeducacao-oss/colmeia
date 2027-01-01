import { interpolate, plural } from '../../i18n/format.js'
import type { Board } from './api.js'
import { messages } from './messages.js'
import { unscheduledBalances } from './time-off-board.js'

const t = messages.mine

export function teamStatus(board: Board): string {
  const waiting = board.pending.filter((card) => card.canDecide).length
  const due = unscheduledBalances(board).length
  if (due > 0) {
    if (waiting === 0 && board.pending.length === 0) return plural(due, t.dueOnly)
    const requests = waiting > 0 ? plural(waiting, t.requests) : plural(board.pending.length, t.teamRequests)
    return interpolate(t.requestsAndDue, { requests, due: plural(due, t.dueShort) })
  }
  if (waiting > 0) return plural(waiting, t.waiting)
  if (board.pending.length > 0) return plural(board.pending.length, t.teamPending)
  return plural(0, t.waiting)
}
