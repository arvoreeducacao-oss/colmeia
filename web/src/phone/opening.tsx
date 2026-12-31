import { longDate, todayIn } from '../i18n/format.js'
import { Bone } from '../ui/bone.js'
import { homeRoute } from './destinations.js'
import { phoneMessages } from './messages.js'
import { TodayBones } from './today-page.js'

export const opensInFrame = (pathname: string) =>
  pathname === homeRoute || pathname === '/me' || pathname.startsWith('/me/')

export function PhoneOpening({ pathname }: { pathname: string }) {
  if (pathname === homeRoute) {
    return (
      <div className="phn" data-place="today">
        <header className="phn-head">
          <p className="phn-date">{longDate(todayIn())}</p>
          <div className="phn-head-line">
            <h1>{phoneMessages.titles.today}</h1>
          </div>
        </header>
        <main className="main phn-main">
          <TodayBones leads={false} />
        </main>
      </div>
    )
  }
  return (
    <div className="phn" data-place="root">
      <p className="e-visually-hidden" role="status">
        {phoneMessages.opening}
      </p>
      <div className="phn-head" aria-hidden="true">
        <div className="phn-head-line">
          <Bone width="46%" height={26} />
        </div>
      </div>
      <main className="main phn-main">
        <div className="phn-bones phn-opening" aria-hidden="true">
          <Bone width="100%" height={104} />
          <Bone width="100%" height={46} />
          <Bone width="72%" height={14} />
          <Bone width="100%" height={46} />
          <Bone width="100%" height={46} />
        </div>
      </main>
    </div>
  )
}
