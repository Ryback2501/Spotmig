import type { HttpResponse } from '../spotify/http-client.ts'
import type { RequestLimit } from './limited-http-client.ts'

export const DEMO_PROBLEMS = [
  'same-account',
  'changing',
  'unavailable',
  'rate-limit',
  'rate-limit-repeated',
  'quota',
  'quota-unknown',
] as const

export type DemoProblem = (typeof DEMO_PROBLEMS)[number]

const RATE_LIMIT: HttpResponse = { status: 429, body: { error: { status: 429 } } }
const EXHAUSTED_QUOTA: HttpResponse = {
  status: 429,
  body: { error: { status: 429, reason: 'QUOTA_EXCEEDED' } },
}

const LIMIT_BY_PROBLEM: Readonly<Partial<Record<DemoProblem, RequestLimit>>> = {
  'rate-limit': { response: { ...RATE_LIMIT, retryAfter: '30' }, endsByItself: true },
  'rate-limit-repeated': { response: { ...RATE_LIMIT, retryAfter: '2' }, endsByItself: false },
  quota: { response: { ...EXHAUSTED_QUOTA, retryAfter: '60' }, endsByItself: false },
  'quota-unknown': { response: EXHAUSTED_QUOTA, endsByItself: false },
}

export function requestLimit(problem: DemoProblem | null): RequestLimit | null {
  return problem === null ? null : (LIMIT_BY_PROBLEM[problem] ?? null)
}
