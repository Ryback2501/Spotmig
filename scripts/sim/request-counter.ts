import type { AccountRequest, HttpRequest, HttpResponse } from '../../src/spotify/http-client.ts'

const WRITE_TARGETS = {
  create: /^POST \/v1\/me\/playlists$/,
  add: /^POST \/v1\/playlists\/[^/]+\/items$/,
  save: /^PUT \/v1\/me\/library$/,
} as const

type WriteKind = keyof typeof WRITE_TARGETS

export interface RequestSelector {
  readonly kind: WriteKind | 'any'
  readonly number: number
  readonly playlistName?: string
}

function isKind(kind: RequestSelector['kind'], { method, url }: HttpRequest): boolean {
  return kind === 'any' || WRITE_TARGETS[kind].test(`${method} ${new URL(url).pathname}`)
}

function withoutToken({ method, url, body }: HttpRequest): AccountRequest {
  return { method, url, body }
}

function isSameRequest(one: HttpRequest, other: HttpRequest): boolean {
  return JSON.stringify(withoutToken(one)) === JSON.stringify(withoutToken(other))
}

export class RequestCounter {
  private readonly countedRequests: HttpRequest[] = []
  private hasFailed = false

  async follow(request: HttpRequest, send: () => Promise<HttpResponse>): Promise<HttpResponse> {
    this.count(request)
    this.hasFailed = true
    const response = await send()
    this.hasFailed = response.status >= 400
    return response
  }

  requestNumber(): number {
    return this.countedRequests.length
  }

  isAt({ kind, number }: RequestSelector): boolean {
    const currentRequest = this.countedRequests.at(-1)
    return (
      currentRequest !== undefined &&
      isKind(kind, currentRequest) &&
      this.countedRequests.filter((request) => isKind(kind, request)).length === number
    )
  }

  private count(request: HttpRequest): void {
    const previousRequest = this.countedRequests.at(-1)
    const isSentAgain =
      this.hasFailed && previousRequest !== undefined && isSameRequest(previousRequest, request)
    if (!isSentAgain) {
      this.countedRequests.push(request)
    }
  }
}
