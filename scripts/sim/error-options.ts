import type { HttpResponse } from '../../src/spotify/http-client.ts'
import { chosenError } from './chosen-error.ts'
import type { InjectedError } from './failing-http-client.ts'
import { wholeNumber } from './reading-options.ts'
import { requestSelector, SELECTOR_FORMS, selectorFrom } from './request-selector.ts'
import { UNCERTAIN_WRITE_OPTIONS, uncertainWrite } from './uncertain-write-options.ts'

const DEFAULT_GAP_MILLISECONDS = 100
const ERROR_OPTION_NAMES = [
  'rate-limit-at',
  'quota-at',
  'inject',
  'lose-response-at',
  'suspend-at',
  'fail-before-apply-at',
  'partial-apply-at',
] as const

export const ERROR_OPTIONS = {
  'rate-limit-at': { type: 'string' },
  'quota-at': { type: 'string' },
  inject: { type: 'string' },
  ...UNCERTAIN_WRITE_OPTIONS,
  times: { type: 'string' },
  'retry-after': { type: 'string' },
  gap: { type: 'string' },
} as const

export type ErrorValues = Readonly<Partial<Record<keyof typeof ERROR_OPTIONS, string | undefined>>>

export interface ErrorOptions {
  readonly injectedError: InjectedError | undefined
  readonly gapMilliseconds: number
}

function tooManyRequests(reason: object, retryAfter: string | undefined): HttpResponse {
  const response = { status: 429, body: { error: { status: 429, ...reason } } }
  if (retryAfter === undefined) {
    return response
  }
  return { ...response, retryAfter: String(wholeNumber(retryAfter, '--retry-after', 0)) }
}

function answeredError(error: Omit<InjectedError, 'appliedUriCount'>): InjectedError {
  return { ...error, appliedUriCount: 0 }
}

function errorAtRequest(text: string, times: number): InjectedError {
  const { outcome, suffixText = '' } = chosenError(text) ?? {}
  const selector = requestSelector(suffixText)
  if (outcome === undefined || selector === null) {
    const expected = `<network|400 to 599, except 429>:<selector>, where the selector is ${SELECTOR_FORMS}`
    throw new Error(`--inject needs ${expected}, not "${text}"`)
  }
  return answeredError({ selector, outcome, times })
}

function checkCombination(values: ErrorValues): void {
  if (ERROR_OPTION_NAMES.filter((name) => values[name] !== undefined).length > 1) {
    const optionNames = ERROR_OPTION_NAMES.map((name) => `--${name}`).join(', ')
    throw new Error(`use only one of ${optionNames}`)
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
    const outcome = tooManyRequests({}, values['retry-after'])
    return answeredError({ selector, outcome, times })
  }
  if (quotaAt !== undefined) {
    const selector = selectorFrom(quotaAt, '--quota-at')
    const outcome = tooManyRequests({ reason: 'QUOTA_EXCEEDED' }, values['retry-after'])
    return answeredError({ selector, outcome, times })
  }
  return inject === undefined ? uncertainWrite(values) : errorAtRequest(inject, times)
}

export function errorOptions(values: ErrorValues): ErrorOptions {
  checkCombination(values)
  const { gap = String(DEFAULT_GAP_MILLISECONDS) } = values
  return {
    injectedError: injectedError(values),
    gapMilliseconds: wholeNumber(gap, '--gap', 0),
  }
}
