import type { WaitStorage } from '../spotify/stored-wait.ts'
import type { JobPause } from './job-pause.ts'

export interface JobStorage extends WaitStorage {
  pause(): Promise<JobPause | null>
  savePause(pause: JobPause): Promise<void>
  clearPause(): Promise<void>
}
