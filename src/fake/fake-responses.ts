import type { HttpResponse } from '../spotify/http-client.ts'

export const DEFAULT_LIMIT = 20
export const PLAYLISTS_MAXIMUM_LIMIT = 50

export function refusal(status: number, reason: string): HttpResponse {
  return { status, body: { error: { status, reason } } }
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
