import type { JobPause } from '../engine/job-pause.ts'
import type { AccountIdByRole, JobStorage } from '../engine/job-storage.ts'

export class MemoryJobStorage implements JobStorage {
  private savedWaitEnd: number | null = null
  private savedAccountIdByRole: AccountIdByRole | null = null
  private savedPause: JobPause | null = null

  waitEnd(): Promise<number | null> {
    return Promise.resolve(this.savedWaitEnd)
  }

  saveWaitEnd(time: number): Promise<void> {
    this.savedWaitEnd = time
    return Promise.resolve()
  }

  accountIdByRole(): Promise<AccountIdByRole | null> {
    return Promise.resolve(structuredClone(this.savedAccountIdByRole))
  }

  saveAccountIdByRole(accountIdByRole: AccountIdByRole): Promise<void> {
    this.savedAccountIdByRole = structuredClone(accountIdByRole)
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
