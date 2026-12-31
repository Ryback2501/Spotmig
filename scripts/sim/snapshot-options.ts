import { parseArgs } from 'node:util'

import { ERROR_OPTIONS, type ErrorOptions, errorOptions } from './error-options.ts'
import {
  READING_OPTIONS,
  type ReadingOptions,
  readingOptions,
  wholeNumber,
} from './reading-options.ts'

export interface SnapshotOptions {
  readonly readingOptions: ReadingOptions
  readonly errorOptions: ErrorOptions
  readonly shownPlaylistName: string | undefined
  readonly lastRequestNumber: number | undefined
  readonly exportFile: string | undefined
}

export function snapshotOptions(commandLine: readonly string[]): SnapshotOptions {
  const { values } = parseArgs({
    args: [...commandLine],
    options: {
      ...READING_OPTIONS,
      ...ERROR_OPTIONS,
      show: { type: 'string' },
      'interrupt-at': { type: 'string' },
      export: { type: 'string' },
    },
  })
  const { 'interrupt-at': interruptAt } = values
  return {
    readingOptions: readingOptions(values),
    errorOptions: errorOptions(values),
    shownPlaylistName: values.show,
    lastRequestNumber:
      interruptAt === undefined ? undefined : wholeNumber(interruptAt, '--interrupt-at'),
    exportFile: values.export,
  }
}
