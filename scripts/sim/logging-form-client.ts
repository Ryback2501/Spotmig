import type { FakeTokens } from '../../src/fake/fake-tokens.ts'
import type { Clock } from '../../src/spotify/clock.ts'
import type { FormClient, FormRequest } from '../../src/spotify/form-client.ts'
import { type HttpResponse, NetworkError } from '../../src/spotify/http-client.ts'
import { optionalField } from '../../src/spotify/json-fields.ts'

export interface RefreshLog {
  readonly fakeTokens: FakeTokens
  readonly clock: Clock
  readonly print: (line: string) => void
}

function responseText({ status, body }: HttpResponse): string {
  const reason = optionalField(body, 'error')
  return typeof reason === 'string' ? `${status} ${reason}` : String(status)
}

export class LoggingFormClient implements FormClient {
  private readonly formClient: FormClient
  private readonly refreshLog: RefreshLog

  constructor(formClient: FormClient, refreshLog: RefreshLog) {
    this.formClient = formClient
    this.refreshLog = refreshLog
  }

  async post(request: FormRequest): Promise<HttpResponse> {
    const startedAt = this.refreshLog.clock.now()
    try {
      const response = await this.formClient.post(request)
      this.printRefresh(request, startedAt, responseText(response))
      return response
    } catch (error) {
      if (error instanceof NetworkError) {
        this.printRefresh(request, startedAt, 'network error')
      }
      throw error
    }
  }

  private printRefresh({ form }: FormRequest, startedAt: number, outcome: string): void {
    const { fakeTokens, print } = this.refreshLog
    const owner = fakeTokens.refreshTokenOwner(form['refresh_token'] ?? '')
    const ownerText =
      owner === null
        ? 'an unknown refresh token'
        : `${owner.role}, refresh token ${owner.refreshTokenNumber}`
    print(`refresh  ${startedAt} ms  ${ownerText}  ${outcome}`)
  }
}
