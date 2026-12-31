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

export const RUN_OPTIONS = { ...READING_OPTIONS, ...ERROR_OPTIONS, ...TOKEN_OPTIONS } as const

export interface RunOptions {
  readonly readingOptions: ReadingOptions
  readonly errorOptions: ErrorOptions
  readonly tokenOptions: TokenOptions
}

export function runOptions(values: ReadingValues & ErrorValues & TokenValues): RunOptions {
  return {
    readingOptions: readingOptions(values),
    errorOptions: errorOptions(values),
    tokenOptions: tokenOptions(values),
  }
}
