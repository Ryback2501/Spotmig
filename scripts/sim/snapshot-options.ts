import { parseArgs } from 'node:util'

import type { Role } from '../../src/spotify/spotify-request.ts'
import { wholeNumber } from './reading-options.ts'
import type { RequestSelector } from './request-counter.ts'
import { RUN_OPTIONS, type RunOptions, runOptions } from './run-options.ts'
import { roleNamed } from './role-name.ts'

const SNAPSHOT_OPTIONS = {
  ...RUN_OPTIONS,
  show: { type: 'string' },
  'interrupt-at': { type: 'string' },
  'interrupt-during-wait': { type: 'boolean', default: false },
  'resume-after': { type: 'string' },
  'resume-as': { type: 'string' },
  export: { type: 'string' },
} as const

export interface SnapshotOptions {
  readonly runOptions: RunOptions
  readonly shownPlaylistName: string | undefined
  readonly interruptionSelector: RequestSelector | undefined
  readonly isInterruptedDuringWait: boolean
  readonly resumeAfterSeconds: number | undefined
  readonly otherAccountRole: Role | undefined
  readonly exportFile: string | undefined
}

function otherAccountRoleFrom(text: string): Role {
  const [, roleName = ''] = /^(.*):other$/.exec(text) ?? []
  const role = roleNamed(roleName)
  if (role === undefined) {
    throw new Error(`--resume-as needs <source|destination>:other, not "${text}"`)
  }
  return role
}

export function snapshotOptions(commandLine: readonly string[]): SnapshotOptions {
  const { values } = parseArgs({
    args: [...commandLine],
    options: SNAPSHOT_OPTIONS,
  })
  const {
    'interrupt-at': interruptAt,
    'interrupt-during-wait': isInterruptedDuringWait,
    'resume-after': resumeAfter,
    'resume-as': resumeAs,
  } = values
  const canResume =
    interruptAt !== undefined || isInterruptedDuringWait || resumeAfter !== undefined
  if (resumeAs !== undefined && !canResume) {
    throw new Error('--resume-as needs --interrupt-at, --interrupt-during-wait or --resume-after')
  }
  return {
    runOptions: runOptions(values),
    shownPlaylistName: values.show,
    interruptionSelector:
      interruptAt === undefined
        ? undefined
        : { kind: 'any', number: wholeNumber(interruptAt, '--interrupt-at') },
    isInterruptedDuringWait,
    resumeAfterSeconds:
      resumeAfter === undefined ? undefined : wholeNumber(resumeAfter, '--resume-after', 0),
    otherAccountRole: resumeAs === undefined ? undefined : otherAccountRoleFrom(resumeAs),
    exportFile: values.export,
  }
}
