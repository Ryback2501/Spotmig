import type {
  AccountRequest,
  HttpClient,
  HttpRequest,
  HttpResponse,
} from '../spotify/http-client.ts'
import type { DemoStorage } from './demo-storage.ts'
import { refusalReason } from './fake-responses.ts'

export class WriteKeepingHttpClient implements HttpClient {
  private readonly httpClient: HttpClient
  private readonly demoStorage: DemoStorage
  private unsavedWrites: readonly AccountRequest[] = []

  constructor(httpClient: HttpClient, demoStorage: DemoStorage) {
    this.httpClient = httpClient
    this.demoStorage = demoStorage
  }

  async send(request: HttpRequest): Promise<HttpResponse> {
    const response = await this.httpClient.send(request)
    const { method, url, body } = request
    if (method !== 'GET' && response.status < 300) {
      this.unsavedWrites = [...this.unsavedWrites, { method, url, body }]
    }
    await this.saveWrites()
    if (refusalReason(response) === 'refused-item') {
      await this.demoStorage.saveStruckProblem('refused-item')
    }
    return response
  }

  private async saveWrites(): Promise<void> {
    for (const write of this.unsavedWrites) {
      await this.demoStorage.saveWrite(write)
      this.unsavedWrites = this.unsavedWrites.slice(1)
    }
  }
}
