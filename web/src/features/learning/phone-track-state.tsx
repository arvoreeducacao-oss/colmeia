import { formatCalendarDate, interpolate, plural } from '../../i18n/format.js'
import type { TrackPath } from './api.js'
import { buildMessages } from './build-messages.js'
import { freeSummary } from './free-track.js'
import { messages } from './messages.js'
import { rowState } from './my-tracks-page.js'
import { phoneTracksMessages } from './phone-tracks-messages.js'
import { progressPercent } from './track-view.js'

export function TrackBar({ track }: { track: Pick<TrackPath, 'done' | 'total'> }) {
  return (
    <span
      className="tk-bar"
      role="img"
      aria-label={interpolate(messages.mine.trackProgress, { done: track.done, total: track.total })}
    >
      <i style={{ width: `${progressPercent(track)}%` }} />
    </span>
  )
}

export function trackStateText(track: TrackPath): string {
  const state = rowState(track)
  if (state === 'completed') {
    return track.completedOn
      ? interpolate(messages.mine.states.completedOn, {
          date: formatCalendarDate(track.completedOn, 'short'),
        })
      : messages.mine.states.completed
  }
  const count = track.units.reduce((sum, unit) => sum + unit.lessons.length, 0)
  const lessons = plural(count, track.order === 'free' ? buildMessages.contents : messages.lessons)
  const progress =
    track.order === 'free'
      ? freeSummary(track)
      : interpolate(phoneTracksMessages.lessonsDone, { done: track.done, lessons })
  const amount = track.done > 0 ? progress : lessons
  return `${track.required ? messages.requiredTrack : messages.mine.states[state]}, ${amount}`
}
