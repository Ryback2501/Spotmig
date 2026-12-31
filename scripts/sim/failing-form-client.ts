import type { FormClient, FormRequest } from '../../src/spotify/form-client.ts'
import { type HttpResponse, NetworkError } from '../../src/spotify/http-client.ts'
import type { RefreshError } from './token-options.ts'

export class FailingFormClient implements FormClient {
  private readonly formClient: FormClient
  private readonly refreshError: RefreshError
  private failureCount = 0

  constructor(formClient: FormClient, refreshError: RefreshError) {
    this.formClient = formClient
    this.refreshError = refreshError
  }

  post(request: FormRequest): Promise<HttpResponse> {
    const { outcome, times } = this.refreshError
    if (this.failureCount === times) {
      return this.formClient.post(request)
    }
    this.failureCount += 1
    return outcome instanceof NetworkError ? Promise.reject(outcome) : Promise.resolve(outcome)
  }
}
