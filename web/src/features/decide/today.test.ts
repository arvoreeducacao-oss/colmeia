import { describe, expect, it } from 'vitest'
import type { Decision, DecisionArea } from './decisions.js'
import { decideItems } from './today.js'

const decisions = (...areas: DecisionArea[]) => areas.map((area) => ({ area }) as Decision)

describe('the work of the people team in Hoje', () => {
  it('says how much waits and in which areas, the biggest first', () => {
    expect(
      decideItems(decisions('policies', 'openings', 'enter_and_leave', 'openings', 'policies', 'openings')),
    ).toMatchObject([
      { title: '6 para decidir', detail: 'Vagas, políticas, entradas e saídas', to: '/decide' },
    ])
  })

  it('never names the listening channel', () => {
    const [item] = decideItems(decisions('listening', 'listening', 'time_off'))
    expect(item).toMatchObject({ title: '3 para decidir', detail: 'Férias' })
    expect(decideItems(decisions('listening'))[0]?.detail).toBe('Abra a caixa para ver')
  })

  it('keeps the way in when nothing waits', () => {
    expect(decideItems([])).toMatchObject([{ title: 'Nada para decidir', detail: 'A caixa está em dia' }])
  })
})
