import { parseArgs } from 'node:util'

import {
  READING_OPTIONS,
  type ReadingOptions,
  readingOptions,
  wholeNumber,
} from './reading-options.ts'

export interface SnapshotOptions {
  readonly readingOptions: ReadingOptions
  readonly shownPlaylistName: string | undefined
  readonly lastRequestNumber: number | undefined
  readonly exportFile: string | undefined
}

export function snapshotOptions(commandLine: readonly string[]): SnapshotOptions {
  const { values } = parseArgs({
    args: [...commandLine],
    options: {
      ...READING_OPTIONS,
      show: { type: 'string' },
      'interrupt-at': { type: 'string' },
      export: { type: 'string' },
    },
  })
  const { 'interrupt-at': interruptAt } = values
  return {
    readingOptions: readingOptions(values),
    shownPlaylistName: values.show,
    lastRequestNumber:
      interruptAt === undefined ? undefined : wholeNumber(interruptAt, '--interrupt-at'),
    exportFile: values.export,
  }
}
