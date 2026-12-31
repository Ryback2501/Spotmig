import { parseArgs } from 'node:util'

import type { LikedOrder } from '../../src/engine/library-migration.ts'
import { checkResumeAs, CONTINUE_OPTIONS, continueOptions } from './continue-options.ts'
import { CHANGE_OPTIONS, type ChangeValues } from './destination-changes.ts'
import { LIBRARY_OPTIONS, likedOrderFrom } from './library-options.ts'
import type { RequestSelector } from './request-counter.ts'
import { selectorFrom } from './request-selector.ts'
import { RUN_OPTIONS, type RunOptions, runOptions } from './run-options.ts'
import type { ContinueOptions } from './simulated-job.ts'
import type { RunStops } from './simulated-run.ts'
import type { EditChoice } from './simulated-migration.ts'

const MIGRATE_OPTIONS = {
  ...RUN_OPTIONS,
  ...CHANGE_OPTIONS,
  ...LIBRARY_OPTIONS,
  ...CONTINUE_OPTIONS,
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
  readonly continueOptions: ContinueOptions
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

function optionalSelector(
  text: string | undefined,
  optionName: string,
): RequestSelector | undefined {
  return text === undefined ? undefined : selectorFrom(text, optionName)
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
      interruptionSelector: optionalSelector(interruptAt, '--interrupt-at'),
      pauseSelector: optionalSelector(pauseAt, '--pause-at'),
    },
    continueOptions: { ...continueOptions(values), resumesAfterUserPause },
    editChoice: onEdited === undefined ? undefined : editChoiceFrom(onEdited),
    unsavedItemsText: values['not-in-destination'],
    shownName: values['show-destination'],
    existingPlaylistName: values['destination-has'],
  }
}
