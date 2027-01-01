import { describe, expect, it } from 'vitest'
import { hasScreenBelow, parentOfPage } from './go-back.js'

describe('going back', () => {
  it('knows whether there is a screen of ours below this one', () => {
    expect(hasScreenBelow({ idx: 2 })).toBe(true)
    expect(hasScreenBelow({ idx: 0 })).toBe(false)
  })

  it('goes to the parent when the page was opened by a link', () => {
    expect(hasScreenBelow(null)).toBe(false)
    expect(hasScreenBelow({})).toBe(false)
    expect(hasScreenBelow()).toBe(false)
  })

  it('closes an open part of the page before leaving to the page above it', () => {
    expect(parentOfPage('/me/openings/1/applications/2', '/me/openings', '/me/openings/1')).toBe(
      '/me/openings/1',
    )
    expect(
      parentOfPage('/me/openings/1/applications/2', '/me/openings/1/applications/2', '/me/openings/1'),
    ).toBe('/me/openings/1/applications/2')
    expect(parentOfPage('/me/openings/1', '/me/openings')).toBe('/me/openings')
  })
})
