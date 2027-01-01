import type { JobPause } from './job-pause.ts'

export type JobState =
  | { readonly state: 'running' | 'finished' }
  | { readonly state: 'waiting-rate-limit'; readonly until: number }
  | JobPause

export function isPause(jobState: JobState): jobState is JobPause {
  return !['running', 'finished', 'waiting-rate-limit'].includes(jobState.state)
}

export function resumeTime(jobState: JobState): number | null {
  return 'notBefore' in jobState ? jobState.notBefore : null
}
