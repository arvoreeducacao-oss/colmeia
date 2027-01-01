import type { ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { features } from '../../app/features.js'
import { renderSignedIn } from '../../app/test-render.js'
import { fixtureSession } from '../../session/fixture-session.js'
import type { Session } from '../../session/session.js'
import type { Recovery } from './e2e-api.js'
import { exampleReport, exampleReports } from './example-data.js'
import { ReportsView, rowDetail } from './phone-inbox.js'
import { noticeText, RecoveryView, RequestView } from './phone-recovery.js'
import { SetupView } from './phone-recovery-setup.js'
import { ReportView, SituationActions } from './phone-report.js'
import { HolderLink, PhoneVault, UnlockView } from './phone-vault.js'
import { legacyOpened } from './report-open.js'
import type { VaultData } from './use-vault.js'

vi.mock('../../phone/use-phone.js', () => ({ usePhone: () => true }))

const now = new Date('2026-12-16T15:00:00.000Z')
const nothing = () => undefined
const draw = (page: ReactNode) => renderToStaticMarkup(<MemoryRouter>{page}</MemoryRouter>)
const protocols = exampleReports().map(({ protocol }) => protocol)

const receives: Session = { ...fixtureSession, roles: ['employee', 'listening_recipient'], leads: false }
const receivesInGente: Session = { ...receives, roles: [...receives.roles, 'people_team'] }

const request = (id: string, name: string): Recovery['requests'][number] => ({
  id,
  person: { id: `person-${id}`, name },
  keyId: `key-${id}`,
  publicKey: 'public',
  fingerprint: '7F3A 19C2 E04B',
  device: 'Safari no iPhone',
  createdAt: '2026-12-16T12:12:00.000Z',
})
const recoveryKey = {
  id: 'k',
  publicKey: 'p',
  fingerprint: 'f',
  uses: 0,
  createdAt: '2026-12-01T12:00:00.000Z',
}
const recovery = (over: Partial<Recovery> = {}): Recovery => ({
  holder: { id: 'h', name: 'Teresa Alvim' },
  canManage: false,
  isHolder: true,
  key: recoveryKey,
  requests: [],
  ...over,
})

afterEach(() => {
  vi.useRealTimers()
})

describe('the channel before it is unlocked', () => {
  const locked: VaultData = {
    status: {
      key: { id: 'k', publicKey: 'p', fingerprint: 'f', createdAt: '2026-12-01T12:00:00.000Z', wraps: [] },
      recovery: null,
      request: null,
    },
    recovery: recovery({ isHolder: false }),
  }
  const gate = (resource: Parameters<typeof PhoneVault>[0]['vault']['resource']) =>
    draw(
      <PhoneVault vault={{ resource, reload: nothing }}>
        <p>{protocols.join(' ')}</p>
      </PhoneVault>,
    )

  it('shows no report, no count and no protocol', () => {
    const html = gate({ status: 'ready', data: locked })
    expect(html).toContain('Destrave para ler os relatos')
    for (const protocol of protocols) expect(html).not.toContain(protocol)
    expect(html).not.toContain('esperam resposta')
  })

  it('stays shut while it reads the key and when the key cannot be read', () => {
    for (const resource of [
      { status: 'loading' as const },
      { status: 'error' as const, error: new Error('down') },
    ]) {
      const html = gate(resource)
      for (const protocol of protocols) expect(html).not.toContain(protocol)
    }
  })

  const unlock = (over: Partial<Parameters<typeof UnlockView>[0]> = {}) =>
    draw(
      <UnlockView
        way="pin"
        secret=""
        busy={false}
        problem={null}
        recovery={null}
        onSecret={nothing}
        onSubmit={nothing}
        {...over}
      />,
    )

  it('asks for the PIN with the keyboard of numbers and hides what is typed', () => {
    const html = unlock()
    expect(html).toMatch(/<input[^>]*type="password"[^>]*>/)
    expect(html).toMatch(/<input[^>]*inputMode="numeric"[^>]*>/i)
    expect(html).toContain('href="/listening?recover"')
  })

  it('puts a wrong PIN under the field and a changed key above everything', () => {
    expect(unlock({ problem: 'wrong' })).toMatch(/aria-invalid="true"/)
    const changed = unlock({ problem: 'mismatch' })
    expect(changed.indexOf('role="alert"')).toBeLessThan(changed.indexOf('Destrave para ler'))
  })

  it('takes the keeper of the code to the requests that wait', () => {
    const html = draw(<HolderLink recovery={recovery({ requests: [request('1', 'Otávio Reis')] })} />)
    expect(html).toContain('href="/listening/recovery"')
    expect(draw(<HolderLink recovery={recovery({ key: null })} />)).toContain(
      'href="/listening/recovery/setup"',
    )
    expect(draw(<HolderLink recovery={recovery()} />)).toBe('')
  })
})

describe('the frame of the channel', () => {
  it.each([
    '/listening',
    '/listening/reports/some-report',
    '/listening/recovery',
    '/listening/recovery/setup',
  ])('opens %s in the phone frame, without a name that the app would keep', (path) => {
    for (const session of [receives, receivesInGente]) {
      const html = renderSignedIn(path, session, features)
      expect(html).toContain('data-place="inner" data-bar="none"')
      expect(html).toMatch(/<h2 class="phn-bar-title">[^<]+<\/h2>/)
      expect(html).not.toContain('<h1')
      expect(html).not.toContain('class="app-top"')
    }
  })

  it('is in the account of who receives, and only of them', () => {
    expect(renderSignedIn('/me', receives, features)).toContain('href="/listening"')
    expect(renderSignedIn('/me', receivesInGente, features)).toContain('href="/listening"')
    const someone: Session = { ...receives, roles: ['employee'] }
    expect(renderSignedIn('/me', someone, features)).not.toMatch(/href="\/listening"/)
  })
})

describe('the list of reports', () => {
  const list = (reports = exampleReports(), filter: 'open' | 'closed' | 'all' = 'open') =>
    draw(<ReportsView reports={reports} filter={filter} now={now} onFilter={nothing} />)

  it('says what waits, how long and where it came from, and never who wrote or what', () => {
    const html = list()
    expect(html).toContain('3 relatos esperam resposta')
    const waiting = exampleReports().find(({ protocol }) => protocol === 'B4TR-9WNE')
    expect(waiting && rowDetail(waiting, now)).toBe('Espera resposta há 2 dias, pela página')
    for (const word of ['Anônimo', 'Nina Castro']) expect(html).not.toContain(word)
  })

  it('links every report and shows the closed ones apart', () => {
    const open = list()
    const closed = list(undefined, 'closed')
    for (const { id, status } of exampleReports()) {
      const link = `href="/listening/reports/${id}"`
      expect(open.includes(link)).toBe(status !== 'closed')
      expect(closed.includes(link)).toBe(status === 'closed')
    }
  })

  it('has words for an empty list', () => {
    expect(list([])).toContain('Nenhum relato aberto')
    expect(list([])).not.toContain('esperam resposta')
  })
})

describe('one report', () => {
  const detail = () => exampleReport('6f1d2c3b-4a5e-4f60-8a71-9b0c1d2e3f02')
  const view = (draft = '') => {
    const report = detail()
    return draw(
      <ReportView
        report={report}
        opened={legacyOpened(report)}
        draft={draft}
        onDraft={nothing}
        onSaved={nothing}
      />,
    )
  }

  it('has the conversation, the answer, the people involved and who opened it', () => {
    vi.useFakeTimers({ now, toFake: ['Date'] })
    const html = view()
    const order = [
      'Conversa com quem relatou',
      'Responder a quem relatou',
      'Quem está envolvido',
      'Quem abriu',
    ]
    const places = order.map((title) => html.indexOf(title))
    expect(places.every((place) => place >= 0)).toBe(true)
    expect([...places].sort((a, b) => a - b)).toEqual(places)
    expect(html).toContain('Tentativa recusada')
  })

  it('sends only after something is written', () => {
    const send = /<button[^>]*type="submit"[^>]*>/
    expect(view().match(send)?.[0]).toContain('disabled')
    expect(view('Obrigada.').match(send)?.[0]).not.toContain('disabled')
  })

  it('offers only the changes that the situation allows', () => {
    const actions = (status: 'received' | 'in_review' | 'closed') =>
      draw(
        <SituationActions report={{ ...detail(), status }} busy={false} failed={false} onChange={nothing} />,
      )
    expect(actions('received').match(/<button/g)).toHaveLength(2)
    expect(actions('in_review')).not.toContain('Marcar em análise')
    expect(actions('closed')).toContain('Reabrir relato')
    expect(actions('closed')).not.toContain('Encerrar relato')
  })
})

describe('giving the access back', () => {
  const view = (over: Partial<Parameters<typeof RecoveryView>[0]> = {}) =>
    draw(
      <RecoveryView
        recovery={recovery()}
        names={null}
        requestId={null}
        listed={false}
        onResolved={nothing}
        {...over}
      />,
    )
  const one = recovery({ requests: [request('1', 'Otávio Reis')] })
  const two = recovery({ requests: [request('1', 'Otávio Reis'), request('2', 'Cecília Ramos')] })

  it('opens the only request, and lists them when there are more', () => {
    expect(view({ recovery: one })).toContain('Confirme com Otávio Reis')
    const html = view({ recovery: two })
    expect(html).toContain('href="/listening/recovery?request=2"')
    expect(html).not.toContain('Código de recuperação')
    expect(view({ recovery: two, requestId: '2' })).toContain('Confirme com Cecília Ramos')
  })

  it('never puts someone else in the place of a request that was answered', () => {
    expect(view({ recovery: one, requestId: '2' })).not.toContain('Confirme com')
    expect(view({ recovery: one, listed: true })).not.toContain('Confirme com')
  })

  it('is closed to who does not keep the code', () => {
    const html = view({ recovery: { ...two, isHolder: false } })
    expect(html).not.toContain('Otávio Reis')
    expect(html).not.toContain('Cecília Ramos')
  })

  it('shows the device and the new key to check, and waits for the code', () => {
    const html = draw(
      <RequestView
        request={request('1', 'Otávio Reis')}
        code=""
        state={{ kind: 'idle' }}
        onCode={nothing}
        onGive={nothing}
        onDecline={nothing}
      />,
    )
    expect(html).toContain('Safari no iPhone')
    expect(html).toContain('7F3A 19C2 E04B')
    expect(html.match(/<button[^>]*type="submit"[^>]*>/)?.[0]).toContain('disabled')
  })

  it('names each person who is told once', () => {
    expect(noticeText('Otávio Reis', ['Marta Quintela', 'Otávio Reis'])).toBe(
      'A Colmeia avisa no Slack: Otávio Reis, Marta Quintela.',
    )
    expect(noticeText('Otávio Reis', null)).toContain('Otávio Reis e todas as pessoas')
  })
})

describe('keeping the recovery code', () => {
  const view = (over: Partial<Parameters<typeof SetupView>[0]> = {}) =>
    draw(
      <SetupView
        code="ABCD-EFGH"
        replaces={false}
        confirmed={false}
        problem={null}
        busy={false}
        downloads
        onConfirm={nothing}
        onFinish={nothing}
        {...over}
      />,
    )

  it('offers the file only where a file can be saved', () => {
    expect(view()).toContain('Baixar em arquivo')
    expect(view({ downloads: false })).not.toContain('Baixar em arquivo')
    expect(view({ downloads: false })).toContain('Copiar')
  })

  it('says what is missing before it finishes', () => {
    expect(view()).not.toContain('Marque a caixa')
    expect(view({ problem: 'unchecked' })).toContain('Marque a caixa depois de guardar o código.')
    expect(view({ replaces: true })).toContain('O código anterior deixa de funcionar')
  })
})
