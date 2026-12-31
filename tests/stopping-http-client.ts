import type { HttpClient, HttpRequest, HttpResponse } from '../src/spotify/http-client.ts'

export class StoppingHttpClient implements HttpClient {
  readonly urls: string[] = []
  private readonly httpClient: HttpClient
  private readonly stopAfter: number

  constructor(httpClient: HttpClient, stopAfter: number) {
    this.httpClient = httpClient
    this.stopAfter = stopAfter
  }

  send(request: HttpRequest): Promise<HttpResponse> {
    if (this.urls.length === this.stopAfter) {
      return Promise.reject(new Error('stopped'))
    }
    this.urls.push(request.url)
    return this.httpClient.send(request)
  }
}
