import { describe, expect, it } from 'vitest'
import { hasScreenBelow } from './go-back.js'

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
})
