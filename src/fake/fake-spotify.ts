import type { HttpClient, HttpRequest, HttpResponse } from '../spotify/http-client.ts'
import type { FakeAccount } from './fake-account.ts'

export class FakeSpotify implements HttpClient {
  private readonly source: FakeAccount

  constructor(source: FakeAccount) {
    this.source = source
  }

  changeDuringReads(playlistName: string, changes: number): void {
    throw new Error(`not implemented: change ${playlistName} ${changes} times`)
  }

  send(request: HttpRequest): Promise<HttpResponse> {
    return Promise.reject(
      new Error(`not implemented: ${request.method} ${request.url} for ${this.source.userId}`),
    )
  }
}
