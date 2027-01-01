import { type HttpRequest, type HttpResponse, NetworkError } from '../spotify/http-client.ts'
import { refusal } from './fake-responses.ts'
import type { FakeTokens } from './fake-tokens.ts'
import type { RequestProblem } from './problem-causing-http-client.ts'

export const DEMO_PROBLEMS = [
  'same-account',
  'changing',
  'unavailable',
  'rate-limit',
  'rate-limit-repeated',
  'quota',
  'quota-unknown',
  'connection',
  'forbidden',
  'sign-in',
  'suspended',
  'error',
  'regional',
  'refused-item',
  'not-available',
  'no-locks',
  'no-wake-lock',
  'no-persistence',
  'newer-job',
  'no-storage',
] as const

export type DemoProblem = (typeof DEMO_PROBLEMS)[number]

const CREATION_PATH = /^\/v1\/me\/playlists$/
const ADDITION_PATH = /^\/v1\/playlists\/[^/]+\/items$/
const RATE_LIMIT: HttpResponse = { status: 429, body: { error: { status: 429 } } }
const EXHAUSTED_QUOTA = refusal(429, 'QUOTA_EXCEEDED')

function isPostTo(path: RegExp): (request: HttpRequest) => boolean {
  return ({ method, url }) => method === 'POST' && path.test(new URL(url).pathname)
}

function additionProblem(respond: () => Promise<HttpResponse>): RequestProblem {
  return { isAffected: isPostTo(ADDITION_PATH), respond, endsByItself: false }
}

const UNANSWERED_ADDITION: RequestProblem = {
  isAffected: isPostTo(ADDITION_PATH),
  respond: async (apply) => {
    await apply()
    return new Promise(() => undefined)
  },
  endsByItself: true,
}

function refusedAddition(response: HttpResponse): RequestProblem {
  return additionProblem(() => Promise.resolve(response))
}

function canceledSignIn(fakeTokens: FakeTokens): RequestProblem {
  const cancelSignIn = (): Promise<HttpResponse> => {
    fakeTokens.refuseAllTokens('DESTINATION')
    return Promise.resolve(refusal(401, 'token-not-accepted'))
  }
  return { ...additionProblem(cancelSignIn), endsByItself: true }
}

export function requestProblem(
  demoProblem: DemoProblem | null,
  fakeTokens: FakeTokens,
): RequestProblem | null {
  const problems: Readonly<Partial<Record<DemoProblem, RequestProblem>>> = {
    'rate-limit': { ...refusedAddition({ ...RATE_LIMIT, retryAfter: '30' }), endsByItself: true },
    'rate-limit-repeated': refusedAddition({ ...RATE_LIMIT, retryAfter: '2' }),
    quota: refusedAddition({ ...EXHAUSTED_QUOTA, retryAfter: '60' }),
    'quota-unknown': refusedAddition(EXHAUSTED_QUOTA),
    connection: additionProblem(() => Promise.reject(new NetworkError('the connection is lost'))),
    forbidden: refusedAddition(refusal(403, 'user-not-registered')),
    'sign-in': canceledSignIn(fakeTokens),
    suspended: UNANSWERED_ADDITION,
    error: {
      isAffected: isPostTo(CREATION_PATH),
      respond: () => Promise.resolve(refusal(400, 'refused-creation')),
      endsByItself: false,
    },
  }
  return demoProblem === null ? null : (problems[demoProblem] ?? null)
}
