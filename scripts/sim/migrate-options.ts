import { parseArgs } from 'node:util'

import type { EditChoice } from '../../src/engine/edited-playlists.ts'
import type { LikedOrder } from '../../src/engine/library-migration.ts'
import { checkResumeAs, RESUME_OPTIONS, resumeOptions } from './resume-options.ts'
import { CHANGE_OPTIONS, type ChangeValues } from './destination-changes.ts'
import { LIBRARY_OPTIONS, likedOrderFrom } from './library-options.ts'
import { REPORT_OPTIONS, type ReportOptions, reportOptions } from './report-options.ts'
import { RETRY_OPTIONS, type RetryOptions, retryOptions } from './retry-options.ts'
import { selectorFrom } from './request-selector.ts'
import { RUN_OPTIONS, type RunOptions, runOptions } from './run-options.ts'
import type { ResumeOptions } from './simulated-job.ts'
import { STORED_JOB_OPTIONS, type StoredJobOptions, storedJobOptions } from './storage-options.ts'
import type { RunStops } from './simulated-run.ts'

const MIGRATE_OPTIONS = {
  ...RUN_OPTIONS,
  ...CHANGE_OPTIONS,
  ...LIBRARY_OPTIONS,
  ...RESUME_OPTIONS,
  ...RETRY_OPTIONS,
  ...REPORT_OPTIONS,
  ...STORED_JOB_OPTIONS,
  select: { type: 'string', default: 'all' },
  'then-select': { type: 'string' },
  'show-destination': { type: 'string' },
  'destination-has': { type: 'string' },
  'interrupt-at': { type: 'string' },
  'pause-at': { type: 'string' },
  'then-resume': { type: 'boolean', default: false },
  'on-edited': { type: 'string' },
} as const

export interface MigrateOptions {
  readonly runOptions: RunOptions
  readonly selections: readonly string[]
  readonly likedOrder: LikedOrder
  readonly changeValues: ChangeValues
  readonly runStops: RunStops
  readonly resumeOptions: ResumeOptions
  readonly retryOptions: RetryOptions
  readonly reportOptions: ReportOptions
  readonly storedJobOptions: StoredJobOptions
  readonly editChoice: EditChoice | undefined
  readonly unsavedItemsText: string | undefined
  readonly shownName: string | undefined
  readonly existingPlaylistName: string | undefined
}

function editChoiceFrom(text: string): EditChoice {
  if (text !== 'skip' && text !== 'fresh-copy') {
    throw new Error(`--on-edited needs skip or fresh-copy, not "${text}"`)
  }
  return text
}

export function migrateOptions(commandLine: readonly string[]): MigrateOptions {
  const { values } = parseArgs({ args: [...commandLine], options: MIGRATE_OPTIONS })
  const {
    select,
    'then-select': laterSelect,
    'interrupt-at': interruptAt,
    'pause-at': pauseAt,
    'then-resume': resumesAfterUserPause,
    'on-edited': onEdited,
  } = values
  if (values['edit-destination'] !== undefined && interruptAt === undefined) {
    throw new Error('--edit-destination needs --interrupt-at')
  }
  if (resumesAfterUserPause && pauseAt === undefined) {
    throw new Error('--then-resume needs --pause-at')
  }
  checkResumeAs(values, ['interrupt-at', 'resume-after', 'then-resume'])
  return {
    runOptions: runOptions(values),
    selections: laterSelect === undefined ? [select] : [select, laterSelect],
    likedOrder: likedOrderFrom(values['liked-order']),
    changeValues: values,
    runStops: {
      interruption:
        interruptAt === undefined
          ? undefined
          : { selector: selectorFrom(interruptAt, '--interrupt-at'), mode: 'stored' },
      pauseSelector: pauseAt === undefined ? undefined : selectorFrom(pauseAt, '--pause-at'),
    },
    resumeOptions: { ...resumeOptions(values), resumesAfterUserPause },
    retryOptions: retryOptions(values),
    reportOptions: reportOptions(values),
    storedJobOptions: storedJobOptions(values),
    editChoice: onEdited === undefined ? undefined : editChoiceFrom(onEdited),
    unsavedItemsText: values['not-in-destination'],
    shownName: values['show-destination'],
    existingPlaylistName: values['destination-has'],
  }
}
