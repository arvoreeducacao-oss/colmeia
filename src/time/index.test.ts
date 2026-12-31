import { describe, expect, it } from 'vitest'
import { people } from '../core/fixtures.js'
import { createTimeModule, loadTimeConfig } from './index.js'
import { fakePontoTel } from './pontotel/fake-pontotel.js'
import { asViewer, memoryPeople, memoryTimeline, testPerson } from './testing.js'
import { InMemoryTimeOffRepository } from './time-off/repository.js'

const directory = memoryPeople([testPerson(people.analyst, 'Davi Teste', null)])

describe('time module', () => {
  it('stays off without provider credentials and says why', () => {
    const logs: string[] = []
    const module = createTimeModule({
      config: loadTimeConfig({}),
      people: directory,
      timeline: memoryTimeline(),
      log: (message) => logs.push(message),
    })
    expect(module.startSync()).toBeUndefined()
    expect(logs).toEqual([
      'time clock import disabled: TIME_CLOCK_SOURCE is not pontotel',
      'vacation import disabled: VACATION_SHEET_ID and VACATION_IMPORT_FILE are not set',
    ])
  })

  it('settles the decisions that wait when the loop starts', async () => {
    const repository = new InMemoryTimeOffRepository()
    const module = createTimeModule({
      config: loadTimeConfig({}),
      people: directory,
      timeline: memoryTimeline(),
      timeOffRepository: repository,
      log: () => {},
    })
    const told: string[] = []
    module.onTimeOffDecided(async (decision) => {
      told.push(`${decision.id} ${decision.status}`)
    })
    await repository.save({
      id: 'request-1',
      personId: people.analyst,
      kind: 'day_off',
      status: 'pending',
      startDate: '2027-01-05',
      endDate: '2027-01-05',
      requestedStartDate: '2027-01-05',
      requestedEndDate: '2027-01-05',
      requestedBy: people.analyst,
      requestedAt: '2026-12-15T12:00:00.000Z',
      decidedBy: null,
      decidedAt: null,
    })
    const request = await repository.get('request-1')
    if (!request) throw new Error('the request was not saved')
    await repository.hold(
      request,
      {
        decision: 'declined',
        by: people.manager,
        until: '2020-01-01T00:00:08.000Z',
        startDate: null,
        endDate: null,
      },
      null,
    )
    const loop = module.startDecisions()
    await expect.poll(() => told).toEqual(['request-1 declined'])
    loop.stop()
  })

  it('keeps the vacation import off without the database, even when a source is set', async () => {
    const logs: string[] = []
    const module = createTimeModule({
      config: loadTimeConfig({ VACATION_IMPORT_FILE: '/nowhere/export.xlsx' }),
      people: directory,
      timeline: memoryTimeline(),
      log: (message) => logs.push(message),
    })
    expect(await module.importVacationsOnce()).toBeUndefined()
    expect(module.startSync()).toBeUndefined()
    expect(logs).toContain('vacation import disabled: it needs the database')
  })

  it('logs only counts and shows the clock as not connected in a dry run', async () => {
    const fake = fakePontoTel({
      empregados: [{ id: 1, nome: 'Davi Teste', email: 'davi.teste@example.com' }],
      marcacoes: [{ id: 9, empregado: { id: 1 }, dataHora: new Date(Date.now() - 60_000).toISOString() }],
      afastamentos: [],
    })
    const logs: string[] = []
    const module = createTimeModule({
      config: loadTimeConfig({
        TIME_CLOCK_SOURCE: 'pontotel',
        PONTOTEL_USERNAME: 'reader',
        PONTOTEL_PASSWORD: 'secret',
      }),
      people: directory,
      timeline: memoryTimeline(),
      fetch: fake.fetch,
      log: (message) => logs.push(message),
    })
    expect(await module.syncOnce()).toMatchObject({ write: false, punches: 1 })
    const app = asViewer(module.routes, { personId: people.analyst, roles: ['employee'] })
    const body = await (await app.request('/me/clock')).json()
    expect(body).toMatchObject({ connected: false, punches: [] })
    expect(logs).toEqual([
      'time clock import: {"write":false,"peopleSeen":1,"punches":1,"punchesRemoved":0,"leaves":0,"eventsAppended":0,"unmatchedEmployees":0,"unmatchedPunches":0,"unmatchedLeaves":0}',
    ])
  })

  it('imports and serves the clock of the signed-in person', async () => {
    const fake = fakePontoTel({
      empregados: [{ id: 1, nome: 'Davi Teste', email: 'davi.teste@example.com' }],
      marcacoes: [{ id: 9, empregado: { id: 1 }, dataHora: new Date(Date.now() - 60_000).toISOString() }],
      afastamentos: [],
    })
    const logs: string[] = []
    const module = createTimeModule({
      config: loadTimeConfig({
        TIME_CLOCK_SOURCE: 'pontotel',
        PONTOTEL_USERNAME: 'reader',
        PONTOTEL_PASSWORD: 'secret',
        TIME_CLOCK_IMPORT_WRITE: 'true',
      }),
      people: directory,
      timeline: memoryTimeline(),
      fetch: fake.fetch,
      log: (message) => logs.push(message),
    })
    expect(await module.syncOnce()).toMatchObject({ punches: 1 })
    const app = asViewer(module.routes, { personId: people.analyst, roles: ['employee'] })
    const body = await (await app.request('/me/clock')).json()
    expect(body.status).toBe('working')
    expect((await app.request('/time-off/board')).status).toBe(200)
    expect(logs[0]).toContain('"punches":1')
  })
})
