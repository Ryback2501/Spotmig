import { parseArgs } from 'node:util'

import { ERROR_OPTIONS, type ErrorOptions, errorOptions } from './error-options.ts'
import {
  READING_OPTIONS,
  type ReadingOptions,
  readingOptions,
  wholeNumber,
} from './reading-options.ts'
import type { Interruptions } from './simulated-snapshot.ts'

export interface SnapshotOptions {
  readonly readingOptions: ReadingOptions
  readonly errorOptions: ErrorOptions
  readonly shownPlaylistName: string | undefined
  readonly interruptions: Interruptions
  readonly resumeAfterSeconds: number | undefined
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
      'interrupt-during-wait': { type: 'boolean', default: false },
      'resume-after': { type: 'string' },
      export: { type: 'string' },
    },
  })
  const { 'interrupt-at': interruptAt, 'resume-after': resumeAfter } = values
  return {
    readingOptions: readingOptions(values),
    errorOptions: errorOptions(values),
    shownPlaylistName: values.show,
    interruptions: {
      lastRequestNumber:
        interruptAt === undefined ? Infinity : wholeNumber(interruptAt, '--interrupt-at'),
      isDuringWait: values['interrupt-during-wait'],
    },
    resumeAfterSeconds:
      resumeAfter === undefined ? undefined : wholeNumber(resumeAfter, '--resume-after', 0),
    exportFile: values.export,
  }
}
