import type { Reader } from '../../security/audit.js'
import { type AccrualPeriod, type HeldDecision, settled, type TimeOff, withoutHold } from './rules.js'

export type SentTimeOff = { timeOff: TimeOff; sentAt: string; sentBy: string | null }

export type SettledTimeOff = { timeOff: TimeOff; hasReason: boolean }

export type TimeOffRepository = {
  save(timeOff: TimeOff): Promise<void>
  close(timeOff: TimeOff, declineReason?: string | null): Promise<boolean>
  hold(timeOff: TimeOff, held: HeldDecision, declineReason: string | null): Promise<TimeOff | undefined>
  undoHold(id: string, by: string, now: string): Promise<TimeOff | undefined>
  settleHeld(now: string): Promise<SettledTimeOff[]>
  declineReasons(
    reader: Reader,
    requests: readonly Pick<TimeOff, 'id' | 'personId'>[],
  ): Promise<Map<string, string>>
  get(id: string): Promise<TimeOff | undefined>
  listForPeople(personIds: readonly string[]): Promise<TimeOff[]>
  listApprovedBetween(from: string, to: string): Promise<TimeOff[]>
  getTeamMinimum(teamId: string): Promise<number | null>
  setTeamMinimum(teamId: string, minimum: number | null): Promise<void>
  listHolidays(): Promise<string[]>
  listAccrualPeriods(personIds: readonly string[]): Promise<AccrualPeriod[]>
  listContractTypes(personIds: readonly string[]): Promise<Map<string, string | null>>
  listUnsentToPayroll(): Promise<TimeOff[]>
  markSentToPayroll(ids: readonly string[], by: string, at: string): Promise<number>
  listSentToPayroll(since: string): Promise<SentTimeOff[]>
}

export class InMemoryTimeOffRepository implements TimeOffRepository {
  private readonly items = new Map<string, TimeOff>()
  private readonly minimums = new Map<string, number>()
  private readonly reasons = new Map<string, string>()
  readonly sent = new Map<string, { at: string; by: string }>()
  readonly holidays = new Set<string>()
  readonly accruals: AccrualPeriod[] = []
  readonly contractTypes = new Map<string, string | null>()

  async save(timeOff: TimeOff): Promise<void> {
    this.items.set(timeOff.id, withoutHold(timeOff))
    this.reasons.delete(timeOff.id)
  }

  async close(timeOff: TimeOff, declineReason: string | null = null): Promise<boolean> {
    const current = this.items.get(timeOff.id)
    if (current?.status !== 'pending' || (current.held && timeOff.status !== 'cancelled')) return false
    this.items.set(timeOff.id, withoutHold(timeOff))
    this.keepReason(timeOff.id, declineReason)
    return true
  }

  private keepReason(id: string, reason: string | null) {
    if (reason === null) this.reasons.delete(id)
    else this.reasons.set(id, reason)
  }

  async hold(timeOff: TimeOff, held: HeldDecision, declineReason: string | null) {
    const current = this.items.get(timeOff.id)
    if (current?.status !== 'pending' || current.held) return undefined
    this.items.set(timeOff.id, { ...current, held })
    this.keepReason(timeOff.id, declineReason)
    return this.get(timeOff.id)
  }

  async undoHold(id: string, by: string, now: string) {
    const current = this.items.get(id)
    if (current?.status !== 'pending' || current.held?.by !== by || current.held.until <= now)
      return undefined
    await this.save(current)
    return this.get(id)
  }

  async settleHeld(now: string): Promise<SettledTimeOff[]> {
    const due = [...this.items.values()].filter(
      (item) => item.status === 'pending' && item.held && item.held.until <= now,
    )
    return due.map((item) => {
      const done = settled(item, now)
      this.items.set(item.id, done)
      return { timeOff: { ...done }, hasReason: this.reasons.has(item.id) }
    })
  }

  async declineReasons(_reader: Reader, requests: readonly Pick<TimeOff, 'id' | 'personId'>[]) {
    return new Map(
      requests.flatMap(({ id }) => {
        const reason = this.items.get(id)?.status === 'declined' ? this.reasons.get(id) : undefined
        return reason === undefined ? [] : [[id, reason] as const]
      }),
    )
  }

  async get(id: string): Promise<TimeOff | undefined> {
    const found = this.items.get(id)
    return found ? { ...found } : undefined
  }

  async listForPeople(personIds: readonly string[]): Promise<TimeOff[]> {
    const ids = new Set(personIds)
    return [...this.items.values()]
      .filter((item) => ids.has(item.personId))
      .map((item) => ({ ...item }))
      .sort((a, b) => a.startDate.localeCompare(b.startDate))
  }

  async listApprovedBetween(from: string, to: string): Promise<TimeOff[]> {
    return [...this.items.values()]
      .filter((item) => item.status === 'approved' && item.startDate <= to && item.endDate >= from)
      .map((item) => ({ ...item }))
      .sort((a, b) => a.startDate.localeCompare(b.startDate))
  }

  async getTeamMinimum(teamId: string): Promise<number | null> {
    return this.minimums.get(teamId) ?? null
  }

  async setTeamMinimum(teamId: string, minimum: number | null): Promise<void> {
    if (minimum === null) this.minimums.delete(teamId)
    else this.minimums.set(teamId, minimum)
  }

  async listHolidays(): Promise<string[]> {
    return [...this.holidays].sort()
  }

  async listAccrualPeriods(personIds: readonly string[]): Promise<AccrualPeriod[]> {
    const ids = new Set(personIds)
    return this.accruals
      .filter((accrual) => ids.has(accrual.personId))
      .map((accrual) => ({ ...accrual }))
      .sort((a, b) => a.startDate.localeCompare(b.startDate))
  }

  async listContractTypes(personIds: readonly string[]): Promise<Map<string, string | null>> {
    return new Map(
      personIds.flatMap((id) =>
        this.contractTypes.has(id) ? [[id, this.contractTypes.get(id) ?? null]] : [],
      ),
    )
  }

  async listUnsentToPayroll(): Promise<TimeOff[]> {
    return [...this.items.values()]
      .filter((item) => item.status === 'approved' && !this.sent.has(item.id))
      .map((item) => ({ ...item }))
      .sort((a, b) => a.startDate.localeCompare(b.startDate))
  }

  async markSentToPayroll(ids: readonly string[], by: string, at: string): Promise<number> {
    let count = 0
    for (const id of new Set(ids)) {
      if (this.items.get(id)?.status !== 'approved' || this.sent.has(id)) continue
      this.sent.set(id, { at, by })
      count += 1
    }
    return count
  }

  async listSentToPayroll(since: string): Promise<SentTimeOff[]> {
    return [...this.sent]
      .flatMap(([id, { at, by }]) => {
        const timeOff = this.items.get(id)
        return timeOff && at >= since ? [{ timeOff: { ...timeOff }, sentAt: at, sentBy: by }] : []
      })
      .sort(
        (a, b) => b.sentAt.localeCompare(a.sentAt) || a.timeOff.startDate.localeCompare(b.timeOff.startDate),
      )
  }
}
