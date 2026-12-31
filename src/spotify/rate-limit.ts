import type { HttpResponse } from './http-client.ts'
import { optionalField } from './json-fields.ts'

const RATE_LIMIT_STATUS = 429

export function saysRateLimit({ status }: HttpResponse): boolean {
  return status === RATE_LIMIT_STATUS
}

export function saysQuotaExhausted(response: HttpResponse): boolean {
  const reason = optionalField(optionalField(response.body, 'error'), 'reason')
  return saysRateLimit(response) && reason === 'QUOTA_EXCEEDED'
}

export function retryAfterMilliseconds({ retryAfter = '' }: HttpResponse): number | null {
  return /^\d+$/.test(retryAfter) ? Number(retryAfter) * 1000 : null
}
