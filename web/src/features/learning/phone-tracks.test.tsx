import type { ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { features } from '../../app/features.js'
import { renderSignedIn } from '../../app/test-render.js'
import { fixtureSession } from '../../session/fixture-session.js'
import type { Session } from '../../session/session.js'
import { type Answer, emptyAnswer, type LessonView, type MyLearning, type TrackPath } from './api.js'
import {
  certificateExample,
  checkExample,
  doneExample,
  lessonExample,
  mineExample,
  teamExample,
  teamPeopleExample,
} from './example-data.js'
import { advance, judge, type LessonFlow, select, startFlow } from './lesson-flow.js'
import { forgetLesson, pausedLesson, pauseLesson } from './lesson-pause.js'
import { PhoneAssistantThread } from './phone-assistant.js'
import { PhoneCertificate } from './phone-certificate.js'
import { PhoneChat } from './phone-chat.js'
import { HintThread } from './phone-hint.js'
import { PhoneLessonRunner } from './phone-lesson.js'
import { PhoneTrack } from './phone-track.js'
import { trackStateText } from './phone-track-state.js'
import { PhoneTracksHome } from './phone-tracks.js'
import { PhoneTraining } from './phone-training.js'
import { PhoneViews } from './phone-views.js'
import { plainMode } from './rich-text.js'
import { surveyQuestionsExample } from './survey-example.js'
import { trackItems } from './today.js'
import { personViewsExample } from './visits-example.js'

vi.mock('../../phone/use-phone.js', () => ({ usePhone: () => true }))

const inRouter = (node: ReactNode) => renderToStaticMarkup(<MemoryRouter>{node}</MemoryRouter>)
const employee: Session = { ...fixtureSession, roles: ['employee'], leads: false }
const open = (path: string) => renderSignedIn(path, employee, features)
const trackOf = (id: string) => mineExample.tracks.find((track) => track.id === id) as TrackPath
const security = trackOf('security')
const leading = trackOf('leading-conversations')
const free = mineExample.tracks.find((track) => track.order === 'free') as TrackPath
const finished = (track: TrackPath): TrackPath => ({
  ...track,
  completed: true,
  completedOn: '2026-12-14',
  done: track.total,
})

const order = lessonExample.lesson.questions.map((question) => question.id)
const questionOf = (kind: string) =>
  lessonExample.lesson.questions.find((question) => question.kind === kind)?.id as string
const startAt = (id: string) => startFlow([id, ...order.filter((item) => item !== id)])
const answered = (flow: LessonFlow, id: string, answer: Answer) =>
  judge(select(flow, answer), checkExample(id, answer))
const run = (flow?: LessonFlow, view: LessonView = lessonExample) =>
  inRouter(<PhoneLessonRunner view={view} initial={flow} />)
const lessonOf = (lesson: Partial<LessonView['lesson']>, view: Partial<LessonView> = {}): LessonView => ({
  ...lessonExample,
  lives: null,
  ...view,
  lesson: { ...lessonExample.lesson, tip: null, questions: [], ...lesson },
})

describe('the tracks on the phone', () => {
  it('starts with the lesson to go on with, then one row per track by type, then the team', () => {
    const html = inRouter(<PhoneTracksHome mine={mineExample} team={teamExample} />)
    expect(html).toContain('Você tem 1 trilha obrigatória para concluir.')
    expect(html).toContain('Segurança, 2 de 28 lições feitas')
    expect(html).toContain('href="/me/tracks/security/lessons/email-link"')
    expect(html).toContain('Sequência de 6 dias')
    expect(html).toContain('aria-label="Como contamos a sequência"')
    expect(html.indexOf('id="tk-type-onboarding"')).toBeLessThan(html.indexOf('id="tk-type-development"'))
    expect(html).toContain('Obrigatória, 2 de 28 lições')
    expect(html).toContain('Em andamento, 1 de 2 lições')
    expect(html).toContain('href="/me/tracks/security/team"')
    expect(html).toContain('3 de 5 concluíram')
    expect(html).not.toContain('·')
  })

  it('says when a required track starts while the arrival has not reached it, and keeps it open', () => {
    const [unit] = free.units
    const [lesson] = unit?.lessons ?? []
    if (!unit || !lesson) throw new Error('the example has a lesson')
    const fresh: TrackPath = { ...security, done: 0 }
    const arrival = (opensOn: string | null): TrackPath => ({
      ...free,
      required: false,
      units: [
        {
          ...unit,
          lessons: [{ ...lesson, kind: 'track', linkedTrackId: fresh.id, opensOn, state: 'locked' }],
        },
      ],
    })
    const show = (...tracks: TrackPath[]) => inRouter(<PhoneTracksHome mine={{ ...mineExample, tracks }} />)
    const waiting = show(arrival('2027-01-06'), fresh)
    expect(waiting).toContain('A trilha obrigatória começa em 6 de janeiro de 2027.')
    expect(waiting).toContain('Obrigatória, começa em 6 de janeiro de 2027')
    expect(waiting).toContain('href="/me/tracks?track=security"')
    expect(trackItems({ tracks: [arrival('2027-01-06'), fresh] })).toEqual([])
    for (const html of [show(arrival(null), fresh), show(arrival('2027-01-06'), security)])
      expect(html).toContain('Você tem 1 trilha obrigatória para concluir.')
  })

  it('counts a free track the way its bar does, and says the day a track was finished', () => {
    expect(trackStateText(free)).toBe('Obrigatória, 2 de 5 obrigatórios concluídos')
    expect(trackStateText(finished(security))).toBe('Concluída em 14 de dez')
    expect(trackStateText({ ...leading, done: 0 })).toMatch(/, 2 lições$/)
  })

  it('says when there is no track, and still opens the team', () => {
    const none: MyLearning = { ...mineExample, tracks: [], waiting: 0, current: null, streakDays: 0 }
    expect(inRouter(<PhoneTracksHome mine={none} />)).toContain('Nenhuma trilha para você agora')
    const html = inRouter(<PhoneTracksHome mine={none} team={teamExample} />)
    expect(html).toContain('href="/me/tracks/security/team"')
    expect(html).not.toContain('Sequência')
  })

  it('draws the path: done, now with the way in, locked, and the units still to come', () => {
    const html = inRouter(<PhoneTrack mine={mineExample} track={security} />)
    expect(html.match(/tk-stop is-done/g)).toHaveLength(2)
    expect(html.match(/tk-stop is-now/g)).toHaveLength(1)
    expect(html).toMatch(/class="tk-stop is-now" [^>]*href="\/me\/tracks\/security\/lessons\/email-link"/)
    expect(html).not.toMatch(/<a [^>]*class="tk-stop is-locked"/)
    expect(html).toContain('próxima lição')
    expect(html).toContain('lição bloqueada')
    expect(html).toContain('Mais unidades')
    expect(html).toContain('Unidade 5, 6 lições')
    expect(html).toContain('Sai no fim da trilha')
    expect(html).toContain('href="/me/tracks/security/time"')
  })

  it('keeps the agent, the numbers and the baits in the security track only', () => {
    const html = inRouter(<PhoneTrack mine={mineExample} track={security} />)
    expect(html).toContain('href="/me/tracks/security/assistant"')
    expect(html).toContain('<b>120</b> <span>pontos</span>')
    expect(html).toContain('14 de dez, reportou')
    expect(html).toContain('+50 pontos')
    const other = inRouter(<PhoneTrack mine={mineExample} track={leading} />)
    expect(other).not.toContain('/assistant')
    expect(other).not.toContain('Suas iscas')
  })

  it('opens every unit of a finished track, with the certificate', () => {
    const html = inRouter(<PhoneTrack mine={mineExample} track={finished(security)} />)
    expect(html).toContain('Trilha completa')
    expect(html.match(/class="tk-unit"/g)).toHaveLength(security.units.length)
    expect(html).not.toContain('Mais unidades')
    expect(html).toContain('href="/me/tracks/security/certificate"')
  })

  it('lists a free track by the day of the person, with the day a locked item opens', () => {
    const html = inRouter(<PhoneTrack mine={mineExample} track={{ ...free, dueOn: '2027-01-30' }} />)
    expect(html).toContain('2 de 5 obrigatórios concluídos')
    expect(html).toContain('Prazo: 30 de janeiro de 2027')
    expect(html).toContain('Primeiro dia')
    expect(html).toContain('Abre em 15 de jan')
    expect(html).toContain('href="/me/tracks?track=security"')
  })
})

describe('a lesson on the phone', () => {
  it('asks scam or safe, with the message, the hint and the hearts', () => {
    const html = run()
    expect(html).toContain('tabindex="-1">Chegou esse e-mail no seu trabalho. Dá para confiar?</h2>')
    expect(html).toContain('aria-valuemax="4"')
    expect(html).toContain('aria-label="5 corações"')
    expect(html).toContain('Pedir uma dica')
    expect(html).toMatch(/role="radio"[^>]*>.*Seguro/)
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>Conferir/)
  })

  it('shows the clues over the message after the answer, and says when the question comes back', () => {
    const id = questionOf('judge')
    const right = run(answered(startAt(id), id, { ...emptyAnswer, verdict: 'risky' }))
    expect(right).toContain('class="tk-verdict"')
    expect(right).toContain('class="tk-clues"')
    expect(right).toContain('Continuar')
    expect(right).not.toContain('Pedir uma dica')
    const wrong = run(answered(startAt(id), id, { ...emptyAnswer, verdict: 'safe' }))
    expect(wrong).toContain('class="tk-verdict is-wrong"')
    expect(wrong).toContain('Esta pergunta volta no fim da lição.')
    expect(wrong).toContain('Entendi')
  })

  it('marks the right option when the person picks another one', () => {
    const id = questionOf('choice')
    const html = run(answered(startAt(id), id, { ...emptyAnswer, option: 0 }))
    expect(html).toContain('is-right')
    expect(html).toContain('is-wrong')
    expect(html).toContain('O endereço depois do @')
  })

  it('counts the marks of the inbox and explains each message after the answer', () => {
    const id = questionOf('challenge')
    const none = run(startAt(id))
    expect(none).toContain('Nenhum marcado ainda')
    expect(none).toMatch(/role="checkbox"/)
    const html = run(answered(startAt(id), id, emptyAnswer))
    expect(html).toContain('Golpe. Faltou marcar.')
  })

  it('points at the part of the message that gives the scam away', () => {
    const html = run(startAt(questionOf('spot')))
    expect(html).toContain('Toque na parte que denuncia o risco.')
    expect(html).toContain('class="lr-zone"')
  })

  it('offers to start over when the hearts are gone', () => {
    const id = questionOf('judge')
    const last = answered(startFlow(order, 1), id, { ...emptyAnswer, verdict: 'safe' })
    expect(run(last)).toContain('Esse era o último coração.')
    const html = run(advance(last))
    expect(html).toContain('Acabaram os corações')
    expect(html).toContain('Refazer a lição')
  })

  it('shows a chat as a chat, with the number and the channel', () => {
    const html = inRouter(
      <PhoneChat
        mode={plainMode}
        card={{
          channel: 'whatsapp',
          contactName: 'Número novo',
          notice: 'Este número não está nos seus contatos.',
          messages: [
            { from: 'them', text: 'Troquei de número.', time: '14:02' },
            { from: 'me', text: 'Oi!' },
          ],
        }}
      />,
    )
    expect(html).toContain('<b>Número novo</b>, no WhatsApp</p>')
    expect(html).toContain('<li class="phn-said is-mine"><span class="phn-bubble">Oi!</span></li>')
    expect(html).toContain('14:02')
  })

  it('names who speaks in the hint once per turn', () => {
    const html = inRouter(
      <HintThread
        thread={[
          { from: 'you', text: 'Como eu sei?' },
          { from: 'helper', text: 'Olhe o endereço.' },
          { from: 'helper', text: 'Compare com o nosso.' },
        ]}
      />,
    )
    expect(html.match(/tk-said-by/g)).toHaveLength(2)
  })

  it('waits for the confirmations of a video and opens the materials outside', () => {
    const html = run(
      undefined,
      lessonOf({
        kind: 'video',
        title: 'Boas-vindas',
        video: {
          minutes: 6,
          captions: false,
          url: null,
          materials: [{ id: 'guide', title: 'Guia', detail: 'PDF', url: null }],
          confirmations: [{ id: 'watched', text: 'Assisti até o fim' }],
        },
      }),
    )
    expect(html).toContain('Vídeo de 6 min')
    expect(html).toContain('files/guide" target="_blank" rel="noreferrer"')
    expect(html).toContain('Assisti até o fim')
    expect(html).toContain('id="tk-pending"')
    expect(html).toMatch(/disabled=""[^>]*aria-describedby="tk-pending"/)
  })

  it('opens a reading with where it lives', () => {
    const html = run(undefined, lessonOf({ material: { url: 'https://docs.example.com/guide' } }))
    expect(html).toContain('href="https://docs.example.com/guide"')
    expect(html).toContain('docs.example.com</span>')
    expect(html).toContain('Concluir')
  })

  it('says who reads the survey before the first question, and does not open it twice', () => {
    const survey = { questions: surveyQuestionsExample }
    const html = run(undefined, lessonOf({ survey }))
    expect(html.indexOf('role="note"')).toBeLessThan(html.indexOf('role="radiogroup"'))
    expect(html).toContain('Enviar respostas')
    const again = run(undefined, lessonOf({ survey }, { done: true }))
    expect(again).toContain('Você já respondeu esta pesquisa')
    expect(again).not.toContain('role="radiogroup"')
  })

  it('ends with the points, the first tries, the streak and what comes next', () => {
    const flow = order.reduce((current) => {
      const id = current.queue[0] as string
      return advance(answered(current, id, checkRight(id)))
    }, startFlow(order))
    const html = inRouter(
      <PhoneLessonRunner
        view={lessonExample}
        initial={flow}
        initialSaving={{ status: 'done', done: doneExample }}
      />,
    )
    expect(html).toContain('Lição concluída')
    expect(html).toContain('<b>4 de 4</b> <span>acertos de primeira</span>')
    expect(html).toContain('lições da trilha')
    expect(html).toContain('Rever as pistas da lição')
    expect(html).toContain('Próxima lição')
    expect(html).toContain('Voltar para a trilha')
  })

  it('keeps the place of the lesson while the person asks the agent', () => {
    const id = order[0] as string
    const flow = advance(answered(startFlow(order), id, checkRight(id)))
    expect(pausedLesson(lessonExample)).toBeUndefined()
    pauseLesson(lessonExample, flow)
    expect(pausedLesson(lessonExample)).toBe(flow)
    expect(run()).toContain('aria-valuenow="1"')
    const changed = lessonOf({ questions: lessonExample.lesson.questions.slice(1) })
    expect(pausedLesson(changed)).toBeUndefined()
    forgetLesson(lessonExample)
    expect(pausedLesson(lessonExample)).toBeUndefined()
  })
})

function checkRight(id: string): Answer {
  const question = checkExample(id, emptyAnswer).question
  switch (question.kind) {
    case 'judge':
      return { ...emptyAnswer, verdict: question.answer ?? null }
    case 'spot':
      return { ...emptyAnswer, zones: question.answer ?? [] }
    case 'challenge':
      return { ...emptyAnswer, items: question.items.filter(({ scam }) => scam).map(({ id: item }) => item) }
    default:
      return { ...emptyAnswer, option: question.answer ?? null }
  }
}

describe('what hangs from a track on the phone', () => {
  afterEach(() => vi.useRealTimers())

  it('answers a doubt with the verdict, what weighed and the report', () => {
    const html = inRouter(
      <PhoneAssistantThread
        name="Marta"
        busy
        turns={[
          { id: 0, from: 'you', text: 'Esse link é seguro?' },
          {
            id: 1,
            from: 'agent',
            answer: {
              reply: 'Parece golpe.',
              verdict: 'likely_scam',
              signals: ['Prazo curto'],
              reported: true,
            },
          },
        ]}
      />,
    )
    expect(html).toContain('Oi, Marta.')
    expect(html).toContain('e-dot risk')
    expect(html).toContain('<details class="tk-signals">')
    expect(html).toContain('Reporte registrado')
    expect(html).toContain('aria-hidden="true"><i class="sk-bone')
  })

  it('prints the certificate in the browser and says where to print it inside the app', () => {
    const html = inRouter(<PhoneCertificate certificate={certificateExample} />)
    expect(html).toContain('class="lr-cert"')
    expect(html).toContain('Imprimir ou salvar em PDF</button>')
    const inside = inRouter(<PhoneCertificate certificate={certificateExample} canPrint={false} />)
    expect(inside).not.toContain('<button')
    expect(inside).toContain('abra a Colmeia no navegador')
  })

  it('shows the own time by content, with who reads it', () => {
    const html = inRouter(
      <PhoneViews views={personViewsExample} now={new Date('2026-12-16T12:20:00-03:00')} />,
    )
    expect(html).toContain('Boas-vindas da liderança')
    expect(html).toContain('6 de 6 min')
    expect(html).toContain('Quem vê')
    expect(html.match(/class="tk-watch"/g)).toHaveLength(personViewsExample.contents.length)
  })

  it('lists who finished in the team, with the certificate only for who did', () => {
    const html = inRouter(<PhoneTraining data={teamPeopleExample} />)
    expect(html).toContain('3 de 5 concluíram. LGPD: 4 de 5.')
    expect(html).toContain('Todas, 5')
    expect(html.match(/href="\/me\/tracks\/security\/team\/[^"]+\/certificate"/g)).toHaveLength(3)
    expect(html).toContain('Só o seu time')
    expect(html).not.toContain('Baixar CSV')
  })

  it('filters and searches the team, and says when nobody matches', () => {
    const [first] = teamPeopleExample.people
    const found = inRouter(<PhoneTraining data={teamPeopleExample} initialQuery={first?.name} />)
    expect(found).toContain('1 pessoa encontrada')
    expect(found).toContain('type="search"')
    const nobody = inRouter(<PhoneTraining data={teamPeopleExample} initialQuery="zzz" />)
    expect(nobody).toContain('Ninguém encontrado para &quot;zzz&quot;.')
    const none = inRouter(<PhoneTraining data={teamPeopleExample} initialFilter="not_started" />)
    expect(none).toContain('Ninguém nesta situação.')
  })
})

describe('the tracks in the phone frame', () => {
  it('keeps the bar on the list of tracks, which is a tab for who does not lead', () => {
    const html = open('/me/tracks')
    expect(html).toContain('data-place="root" data-bar="page"')
    expect(html).toContain('phn-bones')
    expect(html).not.toContain('class="lr-')
  })

  it('opens every page inside the tracks in the shape it will have, without the bar', () => {
    for (const path of [
      '/me/tracks?track=security',
      '/me/tracks/security/lessons/email-link',
      '/me/tracks/security/time',
      '/me/tracks/security/certificate',
      '/me/tracks/security/team',
    ]) {
      const html = open(path)
      expect(html, path).toContain('data-place="inner" data-bar="none"')
      expect(html, path).toContain('phn-bones')
      expect(html, path).not.toContain('class="lr-')
    }
  })

  it('leaves a lesson by closing it and the other pages by going back', () => {
    expect(open('/me/tracks/security/lessons/email-link')).toMatch(/phn-bar">.*aria-label="Fechar"/)
    expect(open('/me/tracks/security/time')).toMatch(/phn-bar">.*aria-label="Voltar"/)
  })

  it('asks the agent from the phone field, with the note about the password', () => {
    const html = open('/me/tracks/security/assistant')
    expect(html).toContain('Nunca escreva a sua senha aqui.')
    expect(html).toContain('<textarea')
    expect(html).toContain('Esse e-mail é golpe?')
  })
})
