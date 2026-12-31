const held = new Set<string>()

export function holdReload(key: string): void {
  held.add(key)
}

export function releaseReload(key: string): void {
  held.delete(key)
}

export function isReloadHeld(): boolean {
  return held.size > 0
}
