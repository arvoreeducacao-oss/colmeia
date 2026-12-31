import { describe, expect, it, vi } from 'vitest'
import { type AppBar, appBar, haptic } from './app-bridge.js'

const bar = (version: number): AppBar => ({ version, show: () => undefined, hide: () => undefined })

describe('the app around the page', () => {
  it('draws its own bar only from the version that keeps the lit item and the action', () => {
    expect(appBar({})).toBeNull()
    expect(appBar(undefined)).toBeNull()
    expect(appBar({ toolsAppBar: bar(1) })).toBeNull()
    const current = bar(2)
    expect(appBar({ toolsAppBar: current })).toBe(current)
  })

  it('vibrates when the app can and never breaks the page when it cannot', () => {
    const toolsAppHaptic = vi.fn()
    haptic('done', { toolsAppHaptic })
    expect(toolsAppHaptic).toHaveBeenCalledWith('done')
    expect(() => haptic('done', {})).not.toThrow()
    expect(() =>
      haptic('done', {
        toolsAppHaptic: () => {
          throw new Error('gone')
        },
      }),
    ).not.toThrow()
  })
})
