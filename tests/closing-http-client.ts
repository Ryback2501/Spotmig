import type { HttpClient, HttpRequest, HttpResponse } from '../src/spotify/http-client.ts'

export class ClosingHttpClient implements HttpClient {
  private readonly httpClient: HttpClient
  private remainingCount: number

  constructor(httpClient: HttpClient, requestCount: number) {
    this.httpClient = httpClient
    this.remainingCount = requestCount
  }

  async send(request: HttpRequest): Promise<HttpResponse> {
    const response = await this.httpClient.send(request)
    this.remainingCount -= 1
    if (this.remainingCount <= 0) {
      throw new Error('the tab was closed')
    }
    return response
  }
}
