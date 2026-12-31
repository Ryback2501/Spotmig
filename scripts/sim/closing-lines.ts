import type { JobOutcome } from '../../src/engine/pausable-job.ts'
import type { TokenStorage } from '../../src/spotify/token-storage.ts'
import { outcomeLines } from './outcome-lines.ts'
import type { SimulatedRun } from './simulated-run.ts'

async function tokensLine(tokenStorage: TokenStorage): Promise<string> {
  const tokens = await tokenStorage.tokens()
  const tokenNames = tokens === null ? 'none' : 'access token, expiry time, refresh token'
  return `Tokens of ${tokenStorage.role}: ${tokenNames}`
}

export async function closingLines(
  outcome: JobOutcome,
  { tokenStorageByRole, printsTokens }: SimulatedRun,
): Promise<readonly string[]> {
  const tokenStorages = printsTokens
    ? [tokenStorageByRole.SOURCE, tokenStorageByRole.DESTINATION]
    : []
  return [...(await Promise.all(tokenStorages.map(tokensLine))), ...outcomeLines(outcome)]
}
