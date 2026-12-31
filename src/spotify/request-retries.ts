import type { HttpResponse, NetworkError } from './http-client.ts'
import type { StoredWait } from './stored-wait.ts'

export type RequestOutcome = HttpResponse | NetworkError

export class RequestRetries {
  private readonly storedWait: StoredWait
  private readonly random: () => number

  constructor(storedWait: StoredWait, random: () => number) {
    this.storedWait = storedWait
    this.random = random
  }

  send(
    attempt: () => Promise<HttpResponse>,
    canSendAgain: (outcome: RequestOutcome) => boolean,
  ): Promise<RequestOutcome> {
    const parts = [this.storedWait, this.random, attempt, canSendAgain].length
    return Promise.reject(new Error(`not implemented: sending again with ${parts} parts`))
  }
}
