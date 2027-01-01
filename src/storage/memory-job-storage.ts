import type { JobPause } from '../engine/job-pause.ts'
import type { AccountProfileByRole, JobStorage } from '../engine/job-storage.ts'
import type { Wait } from '../spotify/stored-wait.ts'

export class MemoryJobStorage implements JobStorage {
  private savedWait: Wait | null = null
  private savedAccountProfileByRole: AccountProfileByRole | null = null
  private savedPause: JobPause | null = null

  isSavedByNewerVersion(): Promise<boolean> {
    return Promise.resolve(false)
  }

  wait(): Promise<Wait | null> {
    return Promise.resolve(structuredClone(this.savedWait))
  }

  saveWait(wait: Wait): Promise<void> {
    this.savedWait = structuredClone(wait)
    return Promise.resolve()
  }

  accountProfileByRole(): Promise<AccountProfileByRole | null> {
    return Promise.resolve(structuredClone(this.savedAccountProfileByRole))
  }

  saveAccountProfileByRole(accountProfileByRole: AccountProfileByRole): Promise<void> {
    this.savedAccountProfileByRole = structuredClone(accountProfileByRole)
    return Promise.resolve()
  }

  pause(): Promise<JobPause | null> {
    return Promise.resolve(structuredClone(this.savedPause))
  }

  savePause(pause: JobPause): Promise<void> {
    this.savedPause = structuredClone(pause)
    return Promise.resolve()
  }

  clearPause(): Promise<void> {
    this.savedPause = null
    return Promise.resolve()
  }
}
