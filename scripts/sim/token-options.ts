import type { Role } from '../../src/spotify/spotify-request.ts'
import type { RequestOutcome } from '../../src/spotify/request-retries.ts'
import { chosenError } from './chosen-error.ts'
import type { RequestSelector } from './request-counter.ts'
import { selectorFrom } from './request-selector.ts'

const ROLE_BY_NAME: ReadonlyMap<string, Role> = new Map<string, Role>([
  ['source', 'SOURCE'],
  ['destination', 'DESTINATION'],
])

export const TOKEN_OPTIONS = {
  'expire-at': { type: 'string' },
  rotate: { type: 'boolean', default: false },
  'invalid-grant': { type: 'string' },
  'refresh-error': { type: 'string' },
  'dump-tokens': { type: 'boolean', default: false },
} as const

export interface TokenValues {
  readonly 'expire-at'?: string | undefined
  readonly rotate: boolean
  readonly 'invalid-grant'?: string | undefined
  readonly 'refresh-error'?: string | undefined
  readonly 'dump-tokens': boolean
}

export interface RefreshError {
  readonly outcome: RequestOutcome
  readonly times: number
}

export interface TokenOptions {
  readonly expirySelectors: readonly RequestSelector[]
  readonly refreshTokenUse: 'kept' | 'rotated'
  readonly rejectedRole: Role | undefined
  readonly refreshError: RefreshError | undefined
  readonly printsTokens: boolean
}

function roleFrom(text: string): Role {
  const role = ROLE_BY_NAME.get(text)
  if (role === undefined) {
    throw new Error(`--invalid-grant needs source or destination, not "${text}"`)
  }
  return role
}

function refreshErrorFrom(text: string): RefreshError {
  const { outcome, suffixText = '' } = chosenError(text) ?? {}
  if (outcome === undefined || !/^[1-9]\d*$/.test(suffixText)) {
    const expected = '<network|400 to 599, except 429>:<n>'
    throw new Error(`--refresh-error needs ${expected}, not "${text}"`)
  }
  return { outcome, times: Number(suffixText) }
}

export function tokenOptions(values: TokenValues): TokenOptions {
  const {
    'expire-at': expireAt,
    'invalid-grant': invalidGrant,
    'refresh-error': refreshError,
  } = values
  const selectorTexts = expireAt === undefined ? [] : expireAt.split(',')
  return {
    expirySelectors: selectorTexts.map((text) => selectorFrom(text, '--expire-at')),
    refreshTokenUse: values.rotate ? 'rotated' : 'kept',
    rejectedRole: invalidGrant === undefined ? undefined : roleFrom(invalidGrant),
    refreshError: refreshError === undefined ? undefined : refreshErrorFrom(refreshError),
    printsTokens: values['dump-tokens'],
  }
}
