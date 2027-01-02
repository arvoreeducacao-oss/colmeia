import { CaretRight, Check } from '@phosphor-icons/react'
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { formatCalendarDate, interpolate, plural } from '../../i18n/format.js'
import { haptic } from '../../phone/app-bridge.js'
import { HelpSheet } from '../../phone/help-sheet.js'
import { Bone } from '../../ui/bone.js'
import { Button } from '../../ui/button.js'
import { Dialog } from '../../ui/dialog.js'
import { LightningIcon, LockSimpleIcon, PlayIcon, SealCheckIcon, TrophyIcon } from '../../ui/icons.js'
import { StatusDot } from '../../ui/status-dot.js'
import type { MyLearning, PathLesson, PathUnit, SecurityNumbers, TrackPath } from './api.js'
import { assistantMessages } from './assistant-messages.js'
import { buildMessages } from './build-messages.js'
import { myCertificateRoute } from './certificate-page.js'
import { freeSummary } from './free-track.js'
import type { FromTrack } from './lesson-exit.js'
import { messages } from './messages.js'
import { assistantRoute, lessonRoute, reportPoints, trackRoute } from './my-tracks-page.js'
import { trackStateText } from './phone-track-state.js'
import { phoneTracksMessages } from './phone-tracks-messages.js'
import { byStage, itemFactList } from './stages.js'
import { dueText, focusUnit, unitTips } from './track-view.js'
import { myViewsRoute } from './visits-api.js'
import { visitsMessages } from './visits-messages.js'

const t = phoneTracksMessages
const fromTrack: FromTrack = { fromTrack: true }

export function SecurityTabs({ trackId, on }: { trackId: string; on: 'path' | 'assistant' }) {
  const { tabs } = assistantMessages
  const parts = [
    { id: 'path', to: trackRoute(trackId), label: tabs.path },
    { id: 'assistant', to: assistantRoute(trackId), label: tabs.assistant },
  ] as const
  return (
    <nav className="phn-tabs tk-tabs" aria-label={tabs.label}>
      {parts.map(({ id, to, label }) => (
        <Link
          key={id}
          to={to}
          replace
          aria-current={on === id ? 'page' : undefined}
          onClick={() => {
            if (on !== id) haptic('pick')
          }}
        >
          <span>{label}</span>
        </Link>
      ))}
    </nav>
  )
}

const stateIcons = { done: Check, now: PlayIcon, open: PlayIcon }

const lockedIcons: Partial<Record<PathLesson['kind'], typeof LockSimpleIcon>> = {
  trophy: TrophyIcon,
  challenge: LightningIcon,
}

const lessonFacts = ({ kind, cases }: PathLesson) =>
  kind === 'trophy' || kind === 'challenge' || cases === 0
    ? messages.kinds[kind]
    : `${messages.kinds[kind]}, ${plural(cases, messages.cases)}`

function Stop({ trackId, lesson }: { trackId: string; lesson: PathLesson }) {
  const { state } = lesson
  const Icon = state === 'locked' ? (lockedIcons[lesson.kind] ?? LockSimpleIcon) : stateIcons[state]
  const inner = (
    <>
      <span className="tk-stop-disc" aria-hidden="true">
        <Icon weight={state === 'done' ? 'bold' : 'fill'} />
      </span>
      <span className="tk-stop-text">
        <span className="tk-stop-title">{lesson.title}</span>
        <span className="tk-stop-facts">{lessonFacts(lesson)}</span>
        {state === 'open' ? null : <span className="e-visually-hidden">, {t.lessonStates[state]}</span>}
      </span>
      {state === 'now' ? (
        <span className="e-btn tk-stop-start" aria-hidden="true">
          {messages.mine.start}
        </span>
      ) : null}
    </>
  )
  if (state === 'locked') return <div className="tk-stop is-locked">{inner}</div>
  return (
    <Link className={`tk-stop is-${state}`} to={lessonRoute(trackId, lesson.id)} state={fromTrack}>
      {inner}
    </Link>
  )
}

function Unit({ track, unit, number }: { track: TrackPath; unit: PathUnit; number: number }) {
  const [open, setOpen] = useState(false)
  const tips = unitTips(unit)
  const started = unit.lessons.some((lesson) => lesson.state !== 'locked')
  const done = unit.lessons.filter((lesson) => lesson.state === 'done').length
  return (
    <section className="tk-unit" aria-labelledby={`tk-unit-${unit.id}`}>
      <header className="tk-unit-head">
        <div>
          <p>{interpolate(t.unit, { number })}</p>
          <h2 id={`tk-unit-${unit.id}`}>{unit.title}</h2>
          <p>{interpolate(messages.mine.unitDone, { done, total: unit.lessons.length })}</p>
        </div>
        {started && tips.length > 0 ? (
          <Button
            onClick={() => {
              haptic('tap')
              setOpen(true)
            }}
          >
            {messages.mine.tips.unit}
          </Button>
        ) : null}
      </header>
      <ol className="tk-stops">
        {unit.lessons.map((lesson) => (
          <li key={lesson.id}>
            <Stop trackId={track.id} lesson={lesson} />
          </li>
        ))}
      </ol>
      <Dialog open={open} onClose={() => setOpen(false)} title={messages.mine.tips.band}>
        <dl className="tk-tips">
          {tips.map((item) => (
            <div key={item.id}>
              <dt>{item.title}</dt>
              <dd>{item.tip}</dd>
            </div>
          ))}
        </dl>
      </Dialog>
    </section>
  )
}

function MoreUnits({ units, first }: { units: readonly PathUnit[]; first: number }) {
  if (units.length === 0) return null
  return (
    <section aria-labelledby="tk-more">
      <h2 className="phn-group-title" id="tk-more">
        {t.moreUnits}
      </h2>
      <ul className="phn-rows">
        {units.map((unit, index) => (
          <li key={unit.id}>
            <div className="phn-row">
              <span className="phn-row-text">
                <span className="phn-row-title tk-wrap">{unit.title}</span>
                <span className="phn-row-detail">
                  {interpolate(t.moreUnit, {
                    number: first + index,
                    lessons: plural(unit.lessons.length, messages.lessons),
                  })}
                </span>
              </span>
              <LockSimpleIcon className="tk-lock" weight="fill" aria-hidden="true" />
            </div>
          </li>
        ))}
      </ul>
    </section>
  )
}

function Numbers({ days, numbers }: { days: number; numbers: SecurityNumbers }) {
  const words = messages.mine.numbers
  const cells = [
    { key: 'streak', value: days, forms: words.streak },
    { key: 'points', value: numbers.points, forms: words.points },
    { key: 'reported', value: numbers.reported, forms: words.reported },
    { key: 'bitten', value: numbers.bitten, forms: words.bitten },
  ]
  return (
    <section aria-labelledby="tk-numbers">
      <h2 className="phn-group-title">
        <span id="tk-numbers">{words.title}</span>
        <HelpSheet label={words.helpLabel} text={words.help} />
      </h2>
      <ul className="tk-numbers">
        {cells.map(({ key, value, forms }) => (
          <li key={key}>
            <b>{value}</b> <span>{plural(value, forms)}</span>
          </li>
        ))}
      </ul>
    </section>
  )
}

const baitDay = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' })

function Baits({ baits }: { baits: SecurityNumbers['baits'] }) {
  const words = messages.mine.baits
  return (
    <>
      <section aria-labelledby="tk-surprise">
        <h2 className="phn-group-title" id="tk-surprise">
          {messages.mine.surprise.title}
        </h2>
        <p className="tk-text">{messages.mine.surprise.text}</p>
      </section>
      <section aria-labelledby="tk-baits">
        <h2 className="phn-group-title" id="tk-baits">
          {words.title}
        </h2>
        {baits.length === 0 ? (
          <p className="tk-text">{words.empty}</p>
        ) : (
          <ul className="phn-rows">
            {baits.map((bait) => (
              <li key={`${bait.at}-${bait.result}`}>
                <div className="phn-row">
                  <span className="phn-row-text">
                    <span className="phn-row-title tk-wrap">{bait.theme}</span>
                    <span className="phn-row-detail">
                      {`${formatCalendarDate(baitDay.format(new Date(bait.at)), 'short')}, ${words[bait.result].toLowerCase()}`}
                    </span>
                  </span>
                  {bait.result === 'reported' ? (
                    <b className="tk-gained">{interpolate(t.baitGained, { points: reportPoints })}</b>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  )
}

function TrackLinks({ track }: { track: TrackPath }) {
  return (
    <ul className="phn-rows tk-links">
      <li>
        <Link className="phn-row" to={myViewsRoute(track.id)}>
          <span className="phn-row-text">
            <span className="phn-row-title">{visitsMessages.mine.title}</span>
            <span className="phn-row-detail">{visitsMessages.mine.notice}</span>
          </span>
          <CaretRight className="phn-row-go" weight="bold" aria-hidden="true" />
        </Link>
      </li>
      <li>
        {track.completed ? (
          <Link className="phn-row" to={myCertificateRoute(track.id)}>
            <span className="phn-row-text">
              <span className="phn-row-title">{messages.certificate.open}</span>
            </span>
            <CaretRight className="phn-row-go" weight="bold" aria-hidden="true" />
          </Link>
        ) : (
          <div className="phn-row">
            <span className="phn-row-text">
              <span className="phn-row-title">{messages.certificate.title}</span>
              <span className="phn-row-detail">{t.certificatePending}</span>
            </span>
            <LockSimpleIcon className="tk-lock" weight="fill" aria-hidden="true" />
          </div>
        )}
      </li>
    </ul>
  )
}

function PathTrack({ mine, track }: { mine: MyLearning; track: TrackPath }) {
  const path = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const now = path.current?.querySelector('.tk-stop.is-now')
    if (now && now.getBoundingClientRect().bottom > window.innerHeight)
      now.scrollIntoView({ block: 'center' })
  }, [])
  const security = mine.security?.trackId === track.id ? mine.security : null
  const shown = track.completed ? track.units.length : (focusUnit(track)?.number ?? 0) + 1
  return (
    <div ref={path}>
      {security ? <SecurityTabs trackId={track.id} on="path" /> : null}
      {track.completed ? (
        <div className="phn-lead tk-finished">
          <SealCheckIcon weight="fill" aria-hidden="true" />
          <div>
            <h2>{security ? messages.mine.finished.title : messages.mine.done}</h2>
            <p>{security ? messages.mine.finished.text : trackStateText(track)}</p>
          </div>
        </div>
      ) : track.dueOn ? (
        <p className="phn-summary tk-due">{dueText(track.dueOn)}</p>
      ) : null}
      {track.units.slice(0, shown).map((unit, index) => (
        <Unit key={unit.id} track={track} unit={unit} number={index + 1} />
      ))}
      <MoreUnits units={track.units.slice(shown)} first={shown + 1} />
      {security ? (
        <>
          <Numbers days={mine.streakDays} numbers={security} />
          <Baits baits={security.baits} />
        </>
      ) : null}
      <TrackLinks track={track} />
    </div>
  )
}

function FreeLesson({ trackId, lesson }: { trackId: string; lesson: PathLesson }) {
  const { state } = lesson
  const opens = lesson.opensOn
    ? interpolate(buildMessages.mine.opensOn, { date: formatCalendarDate(lesson.opensOn, 'short') })
    : null
  const inner = (
    <>
      <span className="phn-row-text">
        <span className="phn-row-title tk-wrap">{lesson.title}</span>
        <span className="phn-row-detail">{itemFactList(lesson).join(', ')}</span>
        {state === 'locked' && opens ? <span className="phn-row-detail">{opens}</span> : null}
      </span>
      {state === 'done' ? (
        <span className="tk-state">
          <StatusDot status="ok" />
          {buildMessages.mine.states.done}
        </span>
      ) : null}
    </>
  )
  if (state === 'locked') {
    return (
      <div className="phn-row tk-free-locked">
        {inner}
        <LockSimpleIcon className="tk-lock" weight="fill" aria-hidden="true" />
      </div>
    )
  }
  return (
    <Link
      className="phn-row"
      to={lesson.linkedTrackId ? trackRoute(lesson.linkedTrackId) : lessonRoute(trackId, lesson.id)}
      state={fromTrack}
    >
      {inner}
      <CaretRight className="phn-row-go" weight="bold" aria-hidden="true" />
    </Link>
  )
}

function FreeTrack({ track }: { track: TrackPath }) {
  const stages = byStage(
    track.type,
    track.units.flatMap((unit) => unit.lessons),
  )
  return (
    <>
      <p className="phn-summary">{track.completed ? trackStateText(track) : freeSummary(track)}</p>
      {track.completed || !track.dueOn ? null : <p className="phn-summary tk-due">{dueText(track.dueOn)}</p>}
      {stages.map(({ stage, items }, index) => (
        <section key={stage} aria-labelledby={`tk-stage-${stage}`}>
          <h2 className={stage === 'any' ? 'e-visually-hidden' : 'phn-group-title'}>
            <span id={`tk-stage-${stage}`}>{buildMessages.stages[stage]}</span>
            {index === 0 && stage !== 'any' ? (
              <HelpSheet label={buildMessages.daysHelpLabel} text={buildMessages.daysHelp} />
            ) : null}
          </h2>
          <ul className="phn-rows">
            {items.map((lesson) => (
              <li key={lesson.id}>
                <FreeLesson trackId={track.id} lesson={lesson} />
              </li>
            ))}
          </ul>
        </section>
      ))}
      <TrackLinks track={track} />
    </>
  )
}

export function PhoneTrack({ mine, track }: { mine: MyLearning; track: TrackPath }) {
  return track.order === 'free' ? (
    <FreeTrack track={track} />
  ) : (
    <PathTrack key={track.id} mine={mine} track={track} />
  )
}

export function PhoneTrackBones() {
  return (
    <div role="status" aria-live="polite" aria-busy="true">
      <span className="e-visually-hidden">{t.loading.track}</span>
      <div className="phn-bones" aria-hidden="true">
        <div className="tk-unit-head">
          <div>
            <Bone width="72px" height={11} />
            <Bone width="190px" height={20} />
            <Bone width="86px" height={11} />
          </div>
        </div>
        {['58%', '44%', '52%', '38%', '48%'].map((width) => (
          <div className="tk-stop" key={width}>
            <Bone className="tk-disc-bone" />
            <span className="phn-row-text">
              <Bone width={width} height={15} />
              <Bone width="30%" height={11} />
            </span>
          </div>
        ))}
      </div>
    </div>
  )
}
