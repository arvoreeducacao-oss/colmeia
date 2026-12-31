import { useEffect } from 'react'
import { useParams } from 'react-router'
import { formatCalendarDate, interpolate } from '../../i18n/format.js'
import { HelpSheet } from '../../phone/help-sheet.js'
import { PhoneTrouble } from '../../phone/trouble.js'
import { pageTitle } from '../../shell/page-header.js'
import { Bone } from '../../ui/bone.js'
import { useReloadable } from '../time/use-reloadable.js'
import { messages } from './messages.js'
import { phoneTracksMessages } from './phone-tracks-messages.js'
import { type ContentWatch, loadPersonViews, type PersonViews } from './visits-api.js'
import { visitsMessages } from './visits-messages.js'
import { moment, opensText, viewsSummary, watched, watchGroups } from './visits-view.js'
import './phone-tracks.css'

const t = visitsMessages

function Watch({ content, now }: { content: ContentWatch; now: Date }) {
  const seen = watched(content)
  return (
    <li className="tk-watch">
      <h3>{content.title}</h3>
      <p>{opensText(content, now)}</p>
      {seen || content.lastAt ? (
        <p className="tk-watch-line">
          <b>{seen?.text}</b>
          <span>{content.lastAt ? moment(content.lastAt, now) : null}</span>
        </p>
      ) : null}
      {seen === null || seen.share === null ? null : (
        <span className="tk-bar" aria-hidden="true">
          <i style={{ width: `${seen.share}%` }} />
        </span>
      )}
    </li>
  )
}

export function PhoneViews({ views, now = new Date() }: { views: PersonViews; now?: Date }) {
  const help = interpolate(t.help, { date: formatCalendarDate(views.countedSince, 'long') })
  return (
    <>
      <p className="phn-summary">{viewsSummary(views, true)}</p>
      {watchGroups(views.contents).map((group, index) => (
        <section key={group.id} aria-labelledby={`tk-watch-${group.id}`}>
          <h2 className="phn-group-title">
            <span id={`tk-watch-${group.id}`}>{t.person[group.id]}</span>
            {index === 0 ? <HelpSheet label={t.helpLabel} text={help} /> : null}
          </h2>
          <ul className="tk-watches">
            {group.contents.map((content) => (
              <Watch key={content.lessonId} content={content} now={now} />
            ))}
          </ul>
        </section>
      ))}
      <section aria-labelledby="tk-who">
        <h2 className="phn-group-title" id="tk-who">
          {t.person.who}
        </h2>
        <p className="tk-text">{t.mine.whoText}</p>
      </section>
    </>
  )
}

export function PhoneViewsPage() {
  const { trackId = '' } = useParams()
  const { resource, reload } = useReloadable(() => loadPersonViews(trackId, null))
  useEffect(() => {
    document.title = pageTitle(t.mine.title)
  }, [])
  if (resource.status === 'ready') return <PhoneViews views={resource.data} />
  if (resource.status === 'error') {
    return <PhoneTrouble title={t.mine.loadError} {...messages.failure} onRetry={reload} />
  }
  return (
    <div role="status" aria-live="polite" aria-busy="true">
      <span className="e-visually-hidden">{phoneTracksMessages.loading.time}</span>
      <div className="phn-bones" aria-hidden="true">
        <p className="phn-summary">
          <Bone width="84%" height={14} />
        </p>
        <span className="phn-group-title">
          <Bone width="76px" height={14} />
        </span>
        <ul className="tk-watches">
          {['58%', '44%', '66%', '50%'].map((width) => (
            <li className="tk-watch" key={width}>
              <Bone width={width} height={15} />
              <Bone width="28%" height={11} />
              <Bone width="100%" height={6} />
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}
