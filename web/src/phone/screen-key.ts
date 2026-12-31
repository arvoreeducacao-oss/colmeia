import type { Location } from 'react-router'

type Place = Pick<Location, 'pathname' | 'key'>

export function screenKeys(): (location: Place) => string {
  const known = new Map<string, string>()
  let screen = { pathname: '', key: '' }
  return ({ pathname, key }) => {
    const own = known.get(key) ?? (pathname === screen.pathname ? screen.key : key)
    known.set(key, own)
    screen = { pathname, key: own }
    return own
  }
}
