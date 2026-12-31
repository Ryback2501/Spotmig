import { NetworkError } from '../../src/spotify/http-client.ts'
import type { RequestOutcome } from '../../src/spotify/request-retries.ts'

export interface ChosenError {
  readonly outcome: RequestOutcome
  readonly suffixText: string
}

export function chosenError(text: string): ChosenError | null {
  const [, error, suffixText] = /^(network|[45]\d\d):(.+)$/.exec(text) ?? []
  if (error === undefined || suffixText === undefined || error === '429') {
    return null
  }
  const status = Number(error)
  const outcome =
    error === 'network'
      ? new NetworkError('the simulated network is down')
      : { status, body: { error: { status } } }
  return { outcome, suffixText }
}
