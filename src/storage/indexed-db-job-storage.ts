import type { JobPause } from '../engine/job-pause.ts'
import type { AccountProfileByRole, JobStorage } from '../engine/job-storage.ts'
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

  accountProfileByRole(): Promise<AccountProfileByRole | null> {
    return this.database.read((records) => records.value('account-profile-by-role'))
  }

  saveAccountProfileByRole(accountProfileByRole: AccountProfileByRole): Promise<void> {
    return this.database.change((records) =>
      records.save('account-profile-by-role', accountProfileByRole),
    )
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
