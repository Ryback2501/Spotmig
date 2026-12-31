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
import { STORAGE_OPTIONS, storageKindFrom, type StorageKind } from './storage-options.ts'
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
  ...STORAGE_OPTIONS,
  'same-account': { type: 'boolean', default: false },
  progress: { type: 'boolean', default: false },
} as const

interface JobValues {
  readonly store: string
  readonly 'same-account': boolean
  readonly progress: boolean
}

type RunValues = ReadingValues & ErrorValues & TokenValues & JobValues

export interface RunOptions {
  readonly readingOptions: ReadingOptions
  readonly errorOptions: ErrorOptions
  readonly tokenOptions: TokenOptions
  readonly storageKind: StorageKind
  readonly usesSameAccount: boolean
  readonly printsProgress: boolean
}

export function runOptions(values: RunValues): RunOptions {
  return {
    readingOptions: readingOptions(values),
    errorOptions: errorOptions(values),
    tokenOptions: tokenOptions(values),
    storageKind: storageKindFrom(values.store),
    usesSameAccount: values['same-account'],
    printsProgress: values.progress,
  }
}
