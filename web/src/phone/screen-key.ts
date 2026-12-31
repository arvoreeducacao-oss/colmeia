import type { Location } from 'react-router'

type Place = Pick<Location, 'pathname' | 'search' | 'key'>

export function screenKeys(opens: readonly string[] = []): (location: Place) => string {
  const known = new Map<string, string>()
  let screen = { address: '', key: '' }
  return ({ pathname, search, key }) => {
    const params = new URLSearchParams(search)
    const address = [pathname, ...opens.map((name) => params.get(name) ?? '')].join(' ')
    const own = known.get(key) ?? (address === screen.address ? screen.key : key)
    known.set(key, own)
    screen = { address, key: own }
    return own
  }
}
