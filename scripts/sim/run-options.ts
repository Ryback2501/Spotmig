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

export const RUN_OPTIONS = { ...READING_OPTIONS, ...ERROR_OPTIONS } as const

export interface RunOptions {
  readonly readingOptions: ReadingOptions
  readonly errorOptions: ErrorOptions
}

export function runOptions(values: ReadingValues & ErrorValues): RunOptions {
  return { readingOptions: readingOptions(values), errorOptions: errorOptions(values) }
}
