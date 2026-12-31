import type { JobPause } from './job-pause.ts'

export type JobState =
  | { readonly state: 'running' | 'finished' }
  | { readonly state: 'waiting-rate-limit'; readonly until: number }
  | JobPause
