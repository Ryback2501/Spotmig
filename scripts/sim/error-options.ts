import { type HttpResponse, NetworkError } from '../../src/spotify/http-client.ts'
import { wholeNumber } from './reading-options.ts'
import type { RequestSelector } from './request-counter.ts'

const DEFAULT_GAP_MILLISECONDS = 100
const ERROR_OPTION_NAMES = ['rate-limit-at', 'quota-at', 'inject'] as const

export const ERROR_OPTIONS = {
  'rate-limit-at': { type: 'string' },
  'quota-at': { type: 'string' },
  inject: { type: 'string' },
  times: { type: 'string' },
  'retry-after': { type: 'string' },
  gap: { type: 'string' },
} as const

export type ErrorValues = Readonly<Partial<Record<keyof typeof ERROR_OPTIONS, string | undefined>>>

export interface InjectedError {
  readonly selector: RequestSelector
  readonly outcome: HttpResponse | NetworkError
  readonly times: number
}

export interface ErrorOptions {
  readonly injectedError: InjectedError | undefined
  readonly gapMilliseconds: number
}

function requestSelector(text: string): RequestSelector | null {
  const [, kind, digits] = /^(?:(create|add|save):)?([1-9]\d*)$/.exec(text) ?? []
  if (digits === undefined) {
    return null
  }
  const isWriteKind = kind === 'create' || kind === 'add' || kind === 'save'
  return { kind: isWriteKind ? kind : 'any', number: Number(digits) }
}

function selectorFrom(text: string, optionName: string): RequestSelector {
  const selector = requestSelector(text)
  if (selector === null) {
    throw new Error(`${optionName} needs N, create:N, add:N or save:N, not "${text}"`)
  }
  return selector
}

function tooManyRequests(reason: object, retryAfter: string | undefined): HttpResponse {
  const response = { status: 429, body: { error: { status: 429, ...reason } } }
  if (retryAfter === undefined) {
    return response
  }
  return { ...response, retryAfter: String(wholeNumber(retryAfter, '--retry-after', 0)) }
}

function chosenError(text: string, times: number): InjectedError {
  const [, error = '', selectorText = ''] = /^(network|[45]\d\d):(.+)$/.exec(text) ?? []
  const selector = requestSelector(selectorText)
  if (selector === null || error === '429') {
    const expected = '<network|400 to 599, except 429>:<N|create:N|add:N|save:N>'
    throw new Error(`--inject needs ${expected}, not "${text}"`)
  }
  const outcome =
    error === 'network'
      ? new NetworkError('the simulated network is down')
      : { status: Number(error), body: { error: { status: Number(error) } } }
  return { selector, outcome, times }
}

function checkCombination(values: ErrorValues): void {
  if (ERROR_OPTION_NAMES.filter((name) => values[name] !== undefined).length > 1) {
    throw new Error('use only one of --rate-limit-at, --quota-at and --inject')
  }
  const { 'rate-limit-at': rateLimitAt, 'quota-at': quotaAt, inject } = values
  if (values['retry-after'] !== undefined && rateLimitAt === undefined && quotaAt === undefined) {
    throw new Error('--retry-after needs --rate-limit-at or --quota-at')
  }
  if (values.times !== undefined && rateLimitAt === undefined && inject === undefined) {
    throw new Error('--times needs --rate-limit-at or --inject')
  }
}

function injectedError(values: ErrorValues): InjectedError | undefined {
  const { 'rate-limit-at': rateLimitAt, 'quota-at': quotaAt, inject } = values
  const times = wholeNumber(values.times ?? '1', '--times')
  if (rateLimitAt !== undefined) {
    const selector = selectorFrom(rateLimitAt, '--rate-limit-at')
    return { selector, outcome: tooManyRequests({}, values['retry-after']), times }
  }
  if (quotaAt !== undefined) {
    const selector = selectorFrom(quotaAt, '--quota-at')
    const reason = { reason: 'QUOTA_EXCEEDED' }
    return { selector, outcome: tooManyRequests(reason, values['retry-after']), times }
  }
  return inject === undefined ? undefined : chosenError(inject, times)
}

export function errorOptions(values: ErrorValues): ErrorOptions {
  checkCombination(values)
  const { gap = String(DEFAULT_GAP_MILLISECONDS) } = values
  return {
    injectedError: injectedError(values),
    gapMilliseconds: wholeNumber(gap, '--gap', 0),
  }
}
