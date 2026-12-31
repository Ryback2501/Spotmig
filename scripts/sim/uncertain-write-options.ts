import { NetworkError } from '../../src/spotify/http-client.ts'
import type { InjectedError } from './failing-http-client.ts'
import type { RequestSelector } from './request-counter.ts'
import { requestSelector, selectorFrom } from './request-selector.ts'

export const UNCERTAIN_WRITE_OPTIONS = {
  'lose-response-at': { type: 'string' },
  'suspend-at': { type: 'string' },
  'fail-before-apply-at': { type: 'string' },
  'partial-apply-at': { type: 'string' },
} as const

type UncertainWriteValues = Readonly<
  Partial<Record<keyof typeof UNCERTAIN_WRITE_OPTIONS, string | undefined>>
>

const DROPPED_CONNECTION = {
  outcome: new NetworkError('the simulated connection dropped'),
  times: 1,
}

function lostResponse(selector: RequestSelector): InjectedError {
  return { ...DROPPED_CONNECTION, selector, appliedUriCount: Infinity }
}

function partialAddition(text: string): InjectedError {
  const [, selectorPart = '', digits] = /^(add:.+|\d+):([1-9]\d*)$/.exec(text) ?? []
  const selector = requestSelector(selectorPart)
  if (selector === null) {
    throw new Error(
      `--partial-apply-at needs N:<uris>, add:N:<uris> or add:"<name>":N:<uris>, not "${text}"`,
    )
  }
  return { ...DROPPED_CONNECTION, selector, appliedUriCount: Number(digits) }
}

export function uncertainWrite(values: UncertainWriteValues): InjectedError | undefined {
  const {
    'lose-response-at': loseResponseAt,
    'suspend-at': suspendAt,
    'fail-before-apply-at': failBeforeApplyAt,
    'partial-apply-at': partialApplyAt,
  } = values
  if (loseResponseAt !== undefined) {
    return lostResponse(selectorFrom(loseResponseAt, '--lose-response-at'))
  }
  if (suspendAt !== undefined) {
    return lostResponse(selectorFrom(suspendAt, '--suspend-at'))
  }
  if (failBeforeApplyAt !== undefined) {
    const selector = selectorFrom(failBeforeApplyAt, '--fail-before-apply-at')
    return { ...DROPPED_CONNECTION, selector, appliedUriCount: 0 }
  }
  return partialApplyAt === undefined ? undefined : partialAddition(partialApplyAt)
}
