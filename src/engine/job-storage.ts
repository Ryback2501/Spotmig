import type { AccountProfile } from '../spotify/account-ids.ts'
import type { Role } from '../spotify/spotify-request.ts'
import type { WaitStorage } from '../spotify/stored-wait.ts'
import type { JobPause } from './job-pause.ts'

export type AccountProfileByRole = Readonly<Record<Role, AccountProfile>>

export interface JobStorage extends WaitStorage {
  isSavedByNewerVersion(): Promise<boolean>
  accountProfileByRole(): Promise<AccountProfileByRole | null>
  saveAccountProfileByRole(accountProfileByRole: AccountProfileByRole): Promise<void>
  pause(): Promise<JobPause | null>
  savePause(pause: JobPause): Promise<void>
  clearPause(): Promise<void>
}
