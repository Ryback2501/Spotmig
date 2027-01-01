import type { HttpClient, HttpRequest, HttpResponse } from '../spotify/http-client.ts'

export interface RequestLimit {
  readonly response: HttpResponse
  readonly endsByItself: boolean
}

const ADDITION_PATH = /^\/v1\/playlists\/[^/]+\/items$/

function isAddition({ method, url }: HttpRequest): boolean {
  return method === 'POST' && ADDITION_PATH.test(new URL(url).pathname)
}

export class LimitedHttpClient implements HttpClient {
  private readonly httpClient: HttpClient
  private requestLimit: RequestLimit | null
  private hasFirstAddition = false

  constructor(httpClient: HttpClient, requestLimit: RequestLimit | null) {
    this.httpClient = httpClient
    this.requestLimit = requestLimit
  }

  endLimit(): void {
    this.requestLimit = null
  }

  send(request: HttpRequest): Promise<HttpResponse> {
    if (!isAddition(request)) {
      return this.httpClient.send(request)
    }
    if (this.requestLimit === null || !this.hasFirstAddition) {
      this.hasFirstAddition = true
      return this.httpClient.send(request)
    }
    const { response, endsByItself } = this.requestLimit
    if (endsByItself) {
      this.endLimit()
    }
    return Promise.resolve(response)
  }
}
