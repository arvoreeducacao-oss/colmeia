import { useReloadable } from '../time/use-reloadable.js'
import { ListeningRequestError } from './api.js'
import { type KeyStatus, loadKeyStatus, loadRecovery, type Recovery } from './e2e-api.js'

export type VaultData = { status: KeyStatus | null; recovery: Recovery | null }

export async function loadVault(
  fetcher: typeof fetch = fetch,
  examples: boolean = import.meta.env.DEV,
): Promise<VaultData> {
  const [status, recovery] = await Promise.all([
    loadKeyStatus(fetcher).catch((error: unknown) => {
      const code = error instanceof ListeningRequestError ? error.status : null
      if (code === 403 || (examples && code !== 401)) return null
      throw error
    }),
    loadRecovery(fetcher).catch(() => null),
  ])
  return { status, recovery }
}

export function useVaultData() {
  return useReloadable(() => () => loadVault())
}
