import type { HttpClient, HttpRequest, HttpResponse } from '../spotify/http-client.ts'
import type { DemoStorage } from './demo-storage.ts'
import { refusalReason } from './fake-responses.ts'

export class WriteKeepingHttpClient implements HttpClient {
  private readonly httpClient: HttpClient
  private readonly demoStorage: DemoStorage

  constructor(httpClient: HttpClient, demoStorage: DemoStorage) {
    this.httpClient = httpClient
    this.demoStorage = demoStorage
  }

  async send(request: HttpRequest): Promise<HttpResponse> {
    const response = await this.httpClient.send(request)
    const { method, url, body } = request
    if (method !== 'GET' && response.status < 300) {
      await this.demoStorage.saveWrite({ method, url, body })
    }
    if (refusalReason(response) === 'refused-item') {
      await this.demoStorage.saveStruckProblem('refused-item')
    }
    return response
  }
}
