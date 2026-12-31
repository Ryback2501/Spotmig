import type { FormClient, FormRequest } from '../../src/spotify/form-client.ts'
import { type HttpResponse, NetworkError } from '../../src/spotify/http-client.ts'
import { optionalField } from '../../src/spotify/json-fields.ts'
import type { RequestLog } from './request-log.ts'

function responseText({ status, body }: HttpResponse): string {
  const reason = optionalField(body, 'error')
  return typeof reason === 'string' ? `${status} ${reason}` : String(status)
}

export class LoggingFormClient implements FormClient {
  private readonly formClient: FormClient
  private readonly requestLog: RequestLog

  constructor(formClient: FormClient, requestLog: RequestLog) {
    this.formClient = formClient
    this.requestLog = requestLog
  }

  async post(request: FormRequest): Promise<HttpResponse> {
    const startedAt = this.requestLog.clock.now()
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
    const { fakeTokens, print } = this.requestLog
    const owner = fakeTokens.refreshTokenOwner(form['refresh_token'] ?? '')
    const ownerText =
      owner === null
        ? 'an unknown refresh token'
        : `${owner.role}, refresh token ${owner.refreshTokenNumber}`
    print(`refresh  ${startedAt} ms  ${ownerText}  ${outcome}`)
  }
}
