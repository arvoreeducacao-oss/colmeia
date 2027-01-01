import { useResource } from '../../api/use-resource.js'
import { readItems, type TodayEntry, type TodayItem } from '../../app/phone-entries.js'
import { formatCalendarDate, interpolate, plural } from '../../i18n/format.js'
import { loadMine, type MyLearning, type TrackPath } from './api.js'
import { messages } from './messages.js'
import { lessonRoute, trackRoute } from './my-tracks-page.js'
import { focusUnit, startsOn } from './track-view.js'

const t = messages.today

const nextLesson = (track: TrackPath) => focusUnit(track)?.unit.lessons.find(({ state }) => state === 'now')

export function trackItems({ tracks }: Pick<MyLearning, 'tracks'>): TodayItem[] {
  return tracks
    .filter((track) => track.required && !track.completed && !startsOn(track, tracks))
    .map((track) => {
      const lesson = nextLesson(track)
      const detail = interpolate(plural(track.total, t.detail), { track: track.title, done: track.done })
      const title = lesson?.title ?? track.title
      return {
        id: `track-${track.id}`,
        title,
        detail,
        to: lesson ? lessonRoute(track.id, lesson.id) : trackRoute(track.id),
        due: track.dueOn,
        action: t.action,
        lead: {
          topic: t.topic,
          tone: 'warn',
          title,
          text: track.dueOn
            ? interpolate(t.due, { detail, date: formatCalendarDate(track.dueOn) })
            : interpolate(t.noDue, { detail }),
          action: t.action,
        },
      }
    })
}

export const tracksToday: TodayEntry = {
  id: 'tracks',
  section: 'own',
  order: 4,
  useItems: () => readItems(useResource(loadMine, { live: true }), trackItems),
}
