import { IconContext } from '@phosphor-icons/react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import type { Feature } from '../app/feature.js'
import { destinationsOf } from '../phone/destinations.js'
import { fixtureSession } from '../session/fixture-session.js'
import { buildNav } from '../shell/nav.js'
import { AppsIcon, barIcons, iconText, TeamIcon } from './bar-icons.js'

const shapesIn = (markup: string) => [...markup.matchAll(/\s(?:d|cx|cy|r)="[^"]+"/g)].map(([shape]) => shape)

const features: Feature[] = [
  {
    id: 'own',
    routes: [],
    nav: [
      { slot: 'my_time_off', to: '/me/time-off' },
      { slot: 'my_office', to: '/me/office' },
      { slot: 'my_tracks', to: '/me/tracks' },
    ],
  },
]

describe('drawn icons', () => {
  it('shows in the menu of the computer the same drawing as in the bar of the phone', () => {
    const nav = buildNav(features, { ...fixtureSession, roles: ['employee'] })
    const destinations = destinationsOf(nav).filter(({ items }) => items.length > 0)
    expect(destinations.map(({ id }) => id)).toEqual(['time_off', 'office', 'tracks'])
    for (const { icon, items } of destinations) {
      for (const { icon: MenuIcon } of items) {
        expect(shapesIn(renderToStaticMarkup(<MenuIcon />))).toEqual(shapesIn(iconText(icon)))
      }
    }
  })

  it('fills the drawing when the weight asks for it, on the icon or around it', () => {
    const filled = shapesIn(iconText(barIcons.teamOn))
    expect(shapesIn(renderToStaticMarkup(<TeamIcon weight="fill" />))).toEqual(filled)
    expect(shapesIn(renderToStaticMarkup(<AppsIcon weight="fill" />))).toEqual(
      shapesIn(iconText(barIcons.appsOn)),
    )
    expect(
      shapesIn(
        renderToStaticMarkup(
          <IconContext.Provider value={{ weight: 'fill' }}>
            <TeamIcon />
          </IconContext.Provider>,
        ),
      ),
    ).toEqual(filled)
  })
})
