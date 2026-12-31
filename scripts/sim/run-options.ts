import {
  ERROR_OPTIONS,
  type ErrorOptions,
  errorOptions,
  type ErrorValues,
} from './error-options.ts'
import {
  READING_OPTIONS,
  type ReadingOptions,
  readingOptions,
  type ReadingValues,
} from './reading-options.ts'
import {
  TOKEN_OPTIONS,
  type TokenOptions,
  tokenOptions,
  type TokenValues,
} from './token-options.ts'

export const RUN_OPTIONS = {
  ...READING_OPTIONS,
  ...ERROR_OPTIONS,
  ...TOKEN_OPTIONS,
  'same-account': { type: 'boolean', default: false },
} as const

type RunValues = ReadingValues & ErrorValues & TokenValues & { readonly 'same-account': boolean }

export interface RunOptions {
  readonly readingOptions: ReadingOptions
  readonly errorOptions: ErrorOptions
  readonly tokenOptions: TokenOptions
  readonly usesSameAccount: boolean
}

export function runOptions(values: RunValues): RunOptions {
  return {
    readingOptions: readingOptions(values),
    errorOptions: errorOptions(values),
    tokenOptions: tokenOptions(values),
    usesSameAccount: values['same-account'],
  }
}
