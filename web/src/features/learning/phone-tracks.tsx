import { CaretRight } from '@phosphor-icons/react'
import { useEffect } from 'react'
import { Link, useSearchParams } from 'react-router'
import { formatCalendarDate, interpolate, plural } from '../../i18n/format.js'
import { haptic } from '../../phone/app-bridge.js'
import { HelpSheet } from '../../phone/help-sheet.js'
import { PhoneTrouble } from '../../phone/trouble.js'
import { pageTitle } from '../../shell/page-header.js'
import { Bone } from '../../ui/bone.js'
import { ButtonLink } from '../../ui/button.js'
import { FireIcon } from '../../ui/icons.js'
import { useReloadable } from '../time/use-reloadable.js'
import { loadMine, loadTeam, type MyLearning, type TeamTrack, type TrackPath } from './api.js'
import { freeSummary } from './free-track.js'
import { messages } from './messages.js'
import { lessonRoute, trackRoute } from './my-tracks-page.js'
import { PhoneTrack, PhoneTrackBones } from './phone-track.js'
import { TrackBar, trackStateText } from './phone-track-state.js'
import { phoneTracksMessages } from './phone-tracks-messages.js'
import { dueText, groupByType, pickTrack, startsOn } from './track-view.js'
import { teamRoute } from './training-page.js'
import { useEmailOpened } from './use-email-opened.js'
import './phone-tracks.css'

const t = phoneTracksMessages

function Resume({ mine }: { mine: MyLearning }) {
  const { current } = mine
  const track = mine.tracks.find((item) => item.id === current?.trackId)
  const lesson = track?.units.flatMap((unit) => unit.lessons).find((item) => item.id === current?.lessonId)
  if (!track || !lesson) return null
  return (
    <section className="phn-lead tk-lead" aria-labelledby="tk-lead-title">
      <p className="phn-lead-topic">
        {track.order === 'free'
          ? `${track.title}, ${freeSummary(track)}`
          : interpolate(messages.mine.resume, { track: track.title, done: track.done, total: track.total })}
      </p>
      <h2 className="phn-lead-title" id="tk-lead-title">
        {lesson.title}
      </h2>
      <TrackBar track={track} />
      <ButtonLink variant="primary" to={lessonRoute(track.id, lesson.id)}>
        {track.done > 0 ? messages.mine.keep : messages.mine.start}
      </ButtonLink>
    </section>
  )
}

function Streak({ days }: { days: number }) {
  if (days === 0) return null
  return (
    <p className="tk-streak">
      <FireIcon weight="fill" aria-hidden="true" />
      <b>{interpolate(t.streak, { days: plural(days, messages.mine.days) })}</b>
      <HelpSheet label={messages.mine.streakHelpLabel} text={messages.mine.streakHelp} />
    </p>
  )
}

function requiredSummary({ tracks, waiting }: MyLearning): string {
  const required = tracks.filter((track) => track.required && !track.completed)
  const dates = required.flatMap((track) => startsOn(track, tracks) ?? [])
  const [first] = dates.toSorted()
  if (!first || dates.length < required.length) return plural(waiting, messages.mine.waiting)
  return interpolate(plural(required.length, t.requiredStarts), { date: formatCalendarDate(first, 'long') })
}

function TrackRow({ track, starts }: { track: TrackPath; starts: string | null }) {
  const state = track.required ? messages.requiredTrack : messages.mine.states.fresh
  return (
    <li>
      <Link className="phn-row" to={trackRoute(track.id)}>
        <span className="phn-row-text">
          <span className="phn-row-title tk-wrap">{track.title}</span>
          <span className="phn-row-detail">
            {starts
              ? interpolate(t.startsOn, { state, date: formatCalendarDate(starts, 'long') })
              : trackStateText(track)}
          </span>
          {track.completed || !track.dueOn ? null : (
            <span className="phn-row-detail">{dueText(track.dueOn)}</span>
          )}
          {track.completed || track.done === 0 ? null : <TrackBar track={track} />}
        </span>
        <CaretRight className="phn-row-go" weight="bold" aria-hidden="true" />
      </Link>
    </li>
  )
}

function OwnTeam({ team }: { team: readonly TeamTrack[] }) {
  if (team.length === 0) return null
  return (
    <section aria-labelledby="tk-team">
      <h2 className="phn-group-title">
        <span id="tk-team">{messages.mine.team}</span>
        <HelpSheet label={messages.mine.teamHelpLabel} text={messages.mine.teamHelp} />
      </h2>
      <ul className="phn-rows">
        {team.map((track) => (
          <li key={track.id}>
            <Link className="phn-row" to={teamRoute(track.id)}>
              <span className="phn-row-text">
                <span className="phn-row-title tk-wrap">{track.title}</span>
                <span className="phn-row-detail">
                  {interpolate(t.teamDone, {
                    done: track.done,
                    total: track.total,
                    verb: plural(track.done, messages.proof.concluded),
                  })}
                </span>
              </span>
              <CaretRight className="phn-row-go" weight="bold" aria-hidden="true" />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}

export function PhoneTracksHome({ mine, team = [] }: { mine: MyLearning; team?: readonly TeamTrack[] }) {
  if (mine.tracks.length === 0) {
    return (
      <>
        <section className="tk-none">
          <h2>{messages.mine.empty.title}</h2>
          <p>{messages.mine.empty.text}</p>
        </section>
        <OwnTeam team={team} />
      </>
    )
  }
  return (
    <>
      <p className="phn-summary">{requiredSummary(mine)}</p>
      <Resume mine={mine} />
      <Streak days={mine.streakDays} />
      {groupByType(mine.tracks, mine.types).map(({ type, tracks }) => (
        <section key={type.id} aria-labelledby={`tk-type-${type.id}`}>
          <h2 className="phn-group-title" id={`tk-type-${type.id}`}>
            {type.name}
          </h2>
          <ul className="phn-rows">
            {tracks.map((track) => (
              <TrackRow key={track.id} track={track} starts={startsOn(track, mine.tracks)} />
            ))}
          </ul>
        </section>
      ))}
      <OwnTeam team={team} />
    </>
  )
}

function HomeBones() {
  return (
    <div role="status" aria-live="polite" aria-busy="true">
      <span className="e-visually-hidden">{t.loading.tracks}</span>
      <div className="phn-bones" aria-hidden="true">
        <p className="phn-summary">
          <Bone width="78%" height={14} />
        </p>
        <div className="phn-lead">
          <Bone width="58%" height={12} />
          <Bone width="46%" height={20} />
          <Bone width="100%" height={6} />
          <Bone width="100%" height={46} />
        </div>
        {[['46%'], ['34%', '48%']].map((widths, group) => (
          <div key={widths.join()}>
            <span className="phn-group-title">
              <Bone width={group === 0 ? '92px' : '130px'} height={14} />
            </span>
            {widths.map((width) => (
              <div className="phn-row" key={width}>
                <span className="phn-row-text">
                  <Bone width={width} height={15} />
                  <Bone width="52%" height={11} />
                </span>
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  )
}

export function PhoneTracksPage() {
  const { resource, reload } = useReloadable(() => loadMine)
  const team = useReloadable(() => loadTeam).resource
  const [params] = useSearchParams()
  const requestedId = params.get('track')
  useEmailOpened()
  const track = requestedId && resource.status === 'ready' ? pickTrack(resource.data, requestedId) : undefined
  const title = requestedId ? track?.title : messages.mine.title

  useEffect(() => {
    if (title) document.title = pageTitle(title)
  }, [title])

  if (resource.status === 'loading') return requestedId ? <PhoneTrackBones /> : <HomeBones />
  if (resource.status === 'error') {
    return (
      <PhoneTrouble
        title={messages.mine.loadError}
        {...messages.failure}
        onRetry={() => {
          haptic('tap')
          reload()
        }}
      />
    )
  }
  if (track) return <PhoneTrack mine={resource.data} track={track} />
  return <PhoneTracksHome mine={resource.data} team={team.status === 'ready' ? team.data : []} />
}
