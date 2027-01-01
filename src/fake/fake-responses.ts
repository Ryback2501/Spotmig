import type { HttpResponse } from '../spotify/http-client.ts'
import { optionalField } from '../spotify/json-fields.ts'
import type { FakeAccount } from './fake-account.ts'
import { selectedFields } from './selected-fields.ts'

export const DEFAULT_LIMIT = 20
export const PLAYLISTS_MAXIMUM_LIMIT = 50
export const ITEMS_MAXIMUM_LIMIT = 100

export function refusal(status: number, reason: string): HttpResponse {
  return { status, body: { error: { status, reason } } }
}

export function refusalReason({ body }: HttpResponse): unknown {
  return optionalField(optionalField(body, 'error'), 'reason')
}

export function accountResponse({ accountId, userId, displayName }: FakeAccount): HttpResponse {
  return { status: 200, body: { account_id: accountId, id: userId, display_name: displayName } }
}

export function withSelectedFields(response: HttpResponse, url: URL): HttpResponse {
  const fields = url.searchParams.get('fields')
  if (fields === null || response.status !== 200) {
    return response
  }
  return { status: response.status, body: selectedFields(response.body, fields) }
}

export function pageOf(values: readonly unknown[], url: URL, maximumLimit: number): HttpResponse {
  const limit = Number(url.searchParams.get('limit') ?? DEFAULT_LIMIT)
  const offset = Number(url.searchParams.get('offset') ?? 0)
  if (limit > maximumLimit) {
    return refusal(400, 'over-limit')
  }
  const nextUrl = new URL(url)
  nextUrl.searchParams.set('offset', String(offset + limit))
  const body = {
    items: values.slice(offset, offset + limit),
    limit,
    offset,
    total: values.length,
    next: offset + limit < values.length ? nextUrl.href : null,
  }
  return { status: 200, body }
}
