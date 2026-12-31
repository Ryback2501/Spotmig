import { parseArgs } from 'node:util'

import { wholeNumber } from './reading-options.ts'
import { RUN_OPTIONS, type RunOptions, runOptions } from './run-options.ts'
import type { Interruptions } from './simulated-snapshot.ts'

export interface SnapshotOptions {
  readonly runOptions: RunOptions
  readonly shownPlaylistName: string | undefined
  readonly interruptions: Interruptions
  readonly resumeAfterSeconds: number | undefined
  readonly exportFile: string | undefined
}

export function snapshotOptions(commandLine: readonly string[]): SnapshotOptions {
  const { values } = parseArgs({
    args: [...commandLine],
    options: {
      ...RUN_OPTIONS,
      show: { type: 'string' },
      'interrupt-at': { type: 'string' },
      'interrupt-during-wait': { type: 'boolean', default: false },
      'resume-after': { type: 'string' },
      export: { type: 'string' },
    },
  })
  const { 'interrupt-at': interruptAt, 'resume-after': resumeAfter } = values
  return {
    runOptions: runOptions(values),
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
