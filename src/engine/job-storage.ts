import type { Role } from '../spotify/spotify-request.ts'
import type { WaitStorage } from '../spotify/stored-wait.ts'
import type { JobPause } from './job-pause.ts'

export type AccountIdByRole = Readonly<Record<Role, string>>

export interface JobStorage extends WaitStorage {
  isSavedByNewerVersion(): Promise<boolean>
  accountIdByRole(): Promise<AccountIdByRole | null>
  saveAccountIdByRole(accountIdByRole: AccountIdByRole): Promise<void>
  pause(): Promise<JobPause | null>
  savePause(pause: JobPause): Promise<void>
  clearPause(): Promise<void>
}
