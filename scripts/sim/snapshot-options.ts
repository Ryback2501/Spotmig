import { parseArgs } from 'node:util'

import { checkResumeAs, CONTINUE_OPTIONS, continueOptions } from './continue-options.ts'
import type { Interruption } from './interruption-point.ts'
import { wholeNumber } from './reading-options.ts'
import { RUN_OPTIONS, type RunOptions, runOptions } from './run-options.ts'
import type { ContinueOptions } from './simulated-job.ts'
import type { RunStops } from './simulated-run.ts'

const SNAPSHOT_OPTIONS = {
  ...RUN_OPTIONS,
  ...CONTINUE_OPTIONS,
  show: { type: 'string' },
  'interrupt-at': { type: 'string' },
  'interrupt-during-wait': { type: 'boolean', default: false },
  export: { type: 'string' },
} as const

export interface SnapshotOptions {
  readonly runOptions: RunOptions
  readonly shownPlaylistName: string | undefined
  readonly runStops: RunStops
  readonly continueOptions: ContinueOptions
  readonly exportFile: string | undefined
}

function interruptionAt(text: string): Interruption {
  const selector = { kind: 'any', number: wholeNumber(text, '--interrupt-at') } as const
  return { selector, moment: 'stored' }
}

export function snapshotOptions(commandLine: readonly string[]): SnapshotOptions {
  const { values } = parseArgs({
    args: [...commandLine],
    options: SNAPSHOT_OPTIONS,
  })
  const { 'interrupt-at': interruptAt, 'interrupt-during-wait': isInterruptedDuringWait } = values
  checkResumeAs(values, ['interrupt-at', 'interrupt-during-wait', 'resume-after'])
  return {
    runOptions: runOptions(values),
    shownPlaylistName: values.show,
    runStops: {
      interruption: interruptAt === undefined ? undefined : interruptionAt(interruptAt),
      isInterruptedDuringWait,
    },
    continueOptions: continueOptions(values),
    exportFile: values.export,
  }
}
