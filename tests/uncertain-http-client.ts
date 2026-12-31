import type { FakeSpotify } from '../src/fake/fake-spotify.ts'
import {
  type HttpClient,
  type HttpRequest,
  type HttpResponse,
  NetworkError,
} from '../src/spotify/http-client.ts'
import { listField } from '../src/spotify/json-fields.ts'

export type AdditionFate =
  | 'confirmed'
  | 'response lost'
  | 'never sent'
  | 'interrupted'
  | { readonly appliedCount: number }
  | { readonly status: number }

export class UncertainHttpClient implements HttpClient {
  readonly additionSizes: number[] = []
  readonly readUrls: string[] = []
  readonly statusByReadNumber = new Map<number, number>()
  private readonly fakeSpotify: FakeSpotify
  private readonly additionFates: readonly AdditionFate[]

  constructor(fakeSpotify: FakeSpotify, additionFates: readonly AdditionFate[]) {
    this.fakeSpotify = fakeSpotify
    this.additionFates = additionFates
  }

  send(request: HttpRequest): Promise<HttpResponse> {
    if (request.method === 'POST' && request.url.endsWith('/items')) {
      return this.add(request)
    }
    if (request.method === 'GET' && request.url.includes('/items')) {
      this.readUrls.push(request.url)
      const status = this.statusByReadNumber.get(this.readUrls.length)
      if (status !== undefined) {
        return Promise.resolve({ status, body: {} })
      }
    }
    return this.fakeSpotify.send(request)
  }

  private async add(request: HttpRequest): Promise<HttpResponse> {
    const uris = listField(request.body, 'uris')
    const fate = this.additionFates[this.additionSizes.length] ?? 'confirmed'
    this.additionSizes.push(uris.length)
    if (fate === 'confirmed') {
      return this.fakeSpotify.send(request)
    }
    if (typeof fate === 'object' && 'status' in fate) {
      return { status: fate.status, body: {} }
    }
    if (fate === 'response lost' || fate === 'interrupted') {
      await this.fakeSpotify.send(request)
    } else if (fate !== 'never sent') {
      const body = { uris: uris.slice(0, fate.appliedCount) }
      await this.fakeSpotify.send({ ...request, body })
    }
    if (fate === 'interrupted') {
      throw new Error('the app closed')
    }
    throw new NetworkError('the connection dropped')
  }
}
