import type { JobPause } from '../engine/job-pause.ts'
import type { AccountIdByRole, JobStorage } from '../engine/job-storage.ts'
import type { Wait } from '../spotify/stored-wait.ts'
import type { JobDatabase } from './job-database.ts'

export class IndexedDbJobStorage implements JobStorage {
  private readonly database: JobDatabase

  constructor(database: JobDatabase) {
    this.database = database
  }

  isSavedByNewerVersion(): Promise<boolean> {
    return this.database.isSavedByNewerVersion()
  }

  wait(): Promise<Wait | null> {
    return this.database.read((records) => records.value('wait'))
  }

  saveWait(wait: Wait): Promise<void> {
    return this.database.change((records) => records.save('wait', wait))
  }

  accountIdByRole(): Promise<AccountIdByRole | null> {
    return this.database.read((records) => records.value('account-id-by-role'))
  }

  saveAccountIdByRole(accountIdByRole: AccountIdByRole): Promise<void> {
    return this.database.change((records) => records.save('account-id-by-role', accountIdByRole))
  }

  pause(): Promise<JobPause | null> {
    return this.database.read((records) => records.value('pause'))
  }

  savePause(pause: JobPause): Promise<void> {
    return this.database.change((records) => records.save('pause', pause))
  }

  clearPause(): Promise<void> {
    return this.database.change((records) => records.delete('pause'))
  }
}
