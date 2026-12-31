import type { AccountRequest, HttpResponse } from '../../src/spotify/http-client.ts'
import { listField, textField } from '../../src/spotify/json-fields.ts'
import type { RunPhase } from './run-phase.ts'

const WRITE_TARGETS = {
  create: /^POST \/v1\/me\/playlists$/,
  add: /^POST \/v1\/playlists\/([^/]+)\/items$/,
  save: /^PUT \/v1\/me\/library$/,
} as const

const PLAYLIST_LIST_TARGET = /^GET \/v1\/me\/playlists$/

type WriteKind = keyof typeof WRITE_TARGETS

const WRITE_KINDS: readonly WriteKind[] = ['create', 'add', 'save']

export interface RequestSelector {
  readonly kind: WriteKind | 'retry' | 'any'
  readonly number: number
  readonly playlistName?: string
}

interface CountedRequest {
  readonly request: AccountRequest
  readonly isRetry: boolean
}

function targetOf({ method, url }: AccountRequest): string {
  return `${method} ${new URL(url).pathname}`
}

function isWrite(kind: WriteKind, request: AccountRequest): boolean {
  return WRITE_TARGETS[kind].test(targetOf(request))
}

function isKind(kind: RequestSelector['kind'], { request, isRetry }: CountedRequest): boolean {
  switch (kind) {
    case 'any':
      return true
    case 'retry':
      return isRetry && WRITE_KINDS.some((writeKind) => isWrite(writeKind, request))
    case 'create':
    case 'add':
    case 'save':
      return isWrite(kind, request)
  }
}

function isSameRequest(one: AccountRequest, other: AccountRequest): boolean {
  return (
    one.method === other.method &&
    one.url === other.url &&
    JSON.stringify(one.body) === JSON.stringify(other.body)
  )
}

export class RequestCounter {
  private readonly runPhase: RunPhase
  private readonly countedRequests: CountedRequest[] = []
  private readonly failedIndexes = new Set<number>()
  private readonly playlistNameById = new Map<string, string>()
  private currentIndex = -1

  constructor(runPhase: RunPhase) {
    this.runPhase = runPhase
  }

  async follow(request: AccountRequest, send: () => Promise<HttpResponse>): Promise<HttpResponse> {
    this.count(request)
    const index = this.currentIndex
    this.failedIndexes.add(index)
    const response = await send()
    if (response.status < 400) {
      this.failedIndexes.delete(index)
      this.rememberPlaylistNames(request, response)
    }
    return response
  }

  requestNumber(): number {
    return this.currentIndex + 1
  }

  isAt(selector: RequestSelector): boolean {
    const currentRequest = this.countedRequests[this.currentIndex]
    return (
      currentRequest !== undefined &&
      this.isSelected(currentRequest, selector) &&
      this.countedRequests
        .slice(0, this.currentIndex + 1)
        .filter((request) => this.isSelected(request, selector)).length === selector.number
    )
  }

  private count(request: AccountRequest): void {
    const isRetry = this.runPhase.isRetry()
    const lastIndex = this.countedRequests.findLastIndex(
      (countedRequest) =>
        countedRequest.isRetry === isRetry && isSameRequest(countedRequest.request, request),
    )
    if (this.failedIndexes.has(lastIndex)) {
      this.currentIndex = lastIndex
      return
    }
    this.countedRequests.push({ request, isRetry })
    this.currentIndex = this.countedRequests.length - 1
  }

  private isSelected(
    countedRequest: CountedRequest,
    { kind, playlistName }: RequestSelector,
  ): boolean {
    return (
      isKind(kind, countedRequest) &&
      (playlistName === undefined || this.playlistNameOf(countedRequest.request) === playlistName)
    )
  }

  private playlistNameOf(request: AccountRequest): string | undefined {
    const [, playlistId = ''] = WRITE_TARGETS.add.exec(targetOf(request)) ?? []
    return this.playlistNameById.get(playlistId)
  }

  private rememberPlaylistNames(request: AccountRequest, { body }: HttpResponse): void {
    if (isWrite('create', request)) {
      this.rememberPlaylistName(body)
    }
    if (PLAYLIST_LIST_TARGET.test(targetOf(request))) {
      for (const playlist of listField(body, 'items')) {
        this.rememberPlaylistName(playlist)
      }
    }
  }

  private rememberPlaylistName(playlist: unknown): void {
    this.playlistNameById.set(textField(playlist, 'id'), textField(playlist, 'name'))
  }
}
