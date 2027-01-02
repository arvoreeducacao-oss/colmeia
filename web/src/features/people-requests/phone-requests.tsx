import { Link } from 'react-router'
import { formatCalendarDate, interpolate, plural } from '../../i18n/format.js'
import { PhoneEmpty } from '../../phone/empty.js'
import { PhoneLoading } from '../../phone/loading.js'
import { PhoneGroup, PhoneRow } from '../../phone/rows.js'
import { PhoneTrouble } from '../../phone/trouble.js'
import { PageHeader } from '../../shell/page-header.js'
import { InboxIcon } from '../../ui/bar-icons.js'
import { Bone } from '../../ui/bone.js'
import { ArrowSquareOutIcon } from '../../ui/icons.js'
import { localDate } from '../admission/view.js'
import type { OwnDoor } from '../own-exit/api.js'
import { askExitRoute, exitRoute } from '../own-exit/exit-routes.js'
import { ownExitMessages } from '../own-exit/messages.js'
import type { OwnLinks } from '../quick-links/api.js'
import { quickLinksMessages } from '../quick-links/messages.js'
import { linksIn } from '../quick-links/own-links.js'
import { stageInSentence } from '../recruiting/format.js'
import type { OwnRequest, PeopleRequests } from './api.js'
import { peopleRequestsMessages as t } from './messages.js'
import { usePeopleRequests, waitingOnYou } from './people-requests-page.js'

export function requestLine({ id, createdAt, stageLabel, waitingOnYou: waits }: OwnRequest): string {
  const date = formatCalendarDate(localDate(createdAt))
  return stageLabel && !waits
    ? interpolate(t.phone.staged, { id, date, stage: stageInSentence(stageLabel) })
    : interpolate(t.phone.row, { id, date })
}

function Requests({ id, title, requests }: { id: string; title: string; requests: readonly OwnRequest[] }) {
  if (requests.length === 0) return null
  return (
    <PhoneGroup id={id} title={title} count={requests.length}>
      <ul className="phn-rows">
        {requests.map((request) => (
          <li key={request.id}>
            <PhoneRow
              title={request.title}
              detail={requestLine(request)}
              status={request.stageLabel && !request.waitingOnYou ? 'info' : null}
              whole
              href={request.url}
            />
          </li>
        ))}
      </ul>
    </PhoneGroup>
  )
}

function Benefits({ own }: { own: OwnLinks | null }) {
  const links = linksIn(own, 'benefits')
  if (!own || (links.length === 0 && !own.needsContract)) return null
  return (
    <PhoneGroup
      id="rq-benefits"
      title={quickLinksMessages.benefits}
      aside={
        own.contract ? (
          <span className="rq-for">
            {interpolate(quickLinksMessages.forContract, {
              contract: quickLinksMessages.contracts[own.contract],
            })}
          </span>
        ) : null
      }
    >
      {links.length > 0 ? (
        <ul className="phn-rows">
          {links.map(({ id, title, note, url }) => (
            <li key={id}>
              <PhoneRow title={title} detail={note} whole href={url} />
            </li>
          ))}
        </ul>
      ) : null}
      {own.needsContract ? <p className="mbr-none">{quickLinksMessages.needsContract}</p> : null}
    </PhoneGroup>
  )
}

export function PhoneRequestsView({
  data: { board, requests },
  links = null,
  door = null,
}: {
  data: PeopleRequests
  links?: OwnLinks | null
  door?: OwnDoor | null
}) {
  const waiting = waitingOnYou(requests)
  const benefits = linksIn(links, 'benefits').length > 0
  const exit = door ? (
    <p className="rq-exit">
      <Link className="pr-exit-link" to={door.asked ? exitRoute : askExitRoute}>
        {ownExitMessages.link}
      </Link>
    </p>
  ) : null
  if (!board && !benefits) {
    return (
      <>
        <PhoneEmpty icon={InboxIcon} title={t.off} text={t.phone.offText} />
        {exit}
      </>
    )
  }
  return (
    <div className="phn-page">
      {board && requests.length === 0 && !benefits ? (
        <PhoneEmpty icon={InboxIcon} title={t.empty} text={t.phone.emptyText} />
      ) : null}
      {board && (requests.length > 0 || benefits) ? (
        <p className="phn-summary">
          <b>{plural(requests.length, t.open)}</b>
          {plural(waiting.length, t.waiting)}
        </p>
      ) : null}
      <Requests id="rq-waiting" title={t.groups.waiting} requests={waiting} />
      <Requests
        id="rq-people"
        title={t.groups.people}
        requests={requests.filter((request) => !request.waitingOnYou)}
      />
      <Benefits own={links} />
      {board?.description ? (
        <PhoneGroup id="rq-what" title={t.what}>
          <p className="mbr-none">{board.description}</p>
        </PhoneGroup>
      ) : null}
      {exit}
      {board ? (
        <div className="phn-send rq-send">
          <a
            className="e-btn e-btn-primary"
            href={board.newRequestUrl}
            target="_blank"
            rel="noreferrer noopener"
          >
            <ArrowSquareOutIcon weight="bold" aria-hidden="true" />
            {t.ask}
            <span className="e-visually-hidden">{t.newTab}</span>
          </a>
        </div>
      ) : null}
    </div>
  )
}

function RequestsBones() {
  return (
    <div className="phn-bones" aria-hidden="true">
      <div className="phn-summary">
        <Bone width="74%" height={16} />
      </div>
      {['first', 'second'].map((group) => (
        <div key={group}>
          <div className="phn-group-title">
            <Bone width="148px" height={16} />
          </div>
          {['72%', '58%'].map((width) => (
            <div key={width} className="phn-row">
              <span className="phn-row-text">
                <Bone width={width} height={15} />
                <Bone width="44%" height={11} />
              </span>
            </div>
          ))}
        </div>
      ))}
    </div>
  )
}

export function PhoneRequestsPage() {
  const { resource, links, door } = usePeopleRequests()
  return (
    <>
      <PageHeader title={t.title} />
      {resource.status === 'ready' ? (
        <PhoneRequestsView data={resource.data} links={links} door={door} />
      ) : resource.status === 'error' ? (
        <PhoneTrouble {...t.failure} onRetry={() => resource.retry?.()} />
      ) : (
        <PhoneLoading label={t.loading}>
          <RequestsBones />
        </PhoneLoading>
      )}
    </>
  )
}
