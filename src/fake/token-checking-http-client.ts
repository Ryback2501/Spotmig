import type { HttpClient, HttpRequest, HttpResponse } from '../spotify/http-client.ts'
import type { FakeTokens } from './fake-tokens.ts'

export class TokenCheckingHttpClient implements HttpClient {
  private readonly httpClient: HttpClient
  private readonly fakeTokens: FakeTokens

  constructor(httpClient: HttpClient, fakeTokens: FakeTokens) {
    this.httpClient = httpClient
    this.fakeTokens = fakeTokens
  }

  send({ method, url }: HttpRequest): Promise<HttpResponse> {
    const parts = [this.httpClient, this.fakeTokens].length
    return Promise.reject(new Error(`not implemented: ${method} ${url} with ${parts} parts`))
  }
}
