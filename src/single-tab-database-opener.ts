import { JobLock, type JobLocks } from './browser/job-lock.ts'
import type { PageLanguage } from './i18n/page-language.ts'
import { type IndexedDbEnvironment, JobDatabase } from './storage/job-database.ts'
import type { Page } from './ui/page.ts'
import { busyTabScreen, freeTabScreen } from './ui/tab-screens.ts'

interface DatabaseAccess {
  readonly databaseName: string
  readonly locks: JobLocks | null
  readonly indexedDbEnvironment: IndexedDbEnvironment
}

export class SingleTabDatabaseOpener {
  private readonly page: Page
  private readonly pageLanguage: PageLanguage
  private readonly databaseAccess: DatabaseAccess
  private pendingDatabase: Promise<JobDatabase> | null = null
  private pendingTurn: Promise<void> | null = null

  constructor(page: Page, pageLanguage: PageLanguage, databaseAccess: DatabaseAccess) {
    this.page = page
    this.pageLanguage = pageLanguage
    this.databaseAccess = databaseAccess
  }

  sharedDatabase(): Promise<JobDatabase> {
    const { databaseName, indexedDbEnvironment } = this.databaseAccess
    this.pendingDatabase ??= JobDatabase.open(indexedDbEnvironment, databaseName)
    return this.pendingDatabase
  }

  async ownDatabase(): Promise<JobDatabase> {
    this.pendingTurn ??= this.waitForOtherTabs()
    await this.pendingTurn
    return this.sharedDatabase()
  }

  private waitForOtherTabs(): Promise<void> {
    const { databaseName, locks } = this.databaseAccess
    if (locks === null) {
      this.page.showUnlockedTabsWarning()
    }
    const jobLock = new JobLock(locks, databaseName)
    return new Promise((resolve, reject) => {
      const showBusy = (): void => {
        this.page.show('connect', busyTabScreen(this.pageLanguage))
      }
      const offerJob = (): void => {
        this.page.show('connect', freeTabScreen(this.pageLanguage, resolve))
      }
      jobLock.take({ useJob: resolve, showBusy, offerJob }).catch(reject)
    })
  }
}
