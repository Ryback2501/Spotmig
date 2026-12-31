import type { HttpClient, HttpRequest, HttpResponse } from './http-client.ts'
import type { StoredWait } from './stored-wait.ts'

export class RetryingHttpClient implements HttpClient {
  private readonly httpClient: HttpClient
  private readonly storedWait: StoredWait
  private readonly random: () => number

  constructor(httpClient: HttpClient, storedWait: StoredWait, random: () => number) {
    this.httpClient = httpClient
    this.storedWait = storedWait
    this.random = random
  }

  send({ method, url }: HttpRequest): Promise<HttpResponse> {
    const parts = [this.httpClient, this.storedWait, this.random].length
    return Promise.reject(new Error(`not implemented: ${method} ${url} with ${parts} parts`))
  }
}
