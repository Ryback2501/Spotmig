import { JobLock, type JobLocks } from './browser/job-lock.ts'
import type { PageLanguage } from './i18n/page-language.ts'
import { JobDatabase } from './storage/job-database.ts'
import type { Page } from './ui/page.ts'
import { busyTabScreen, freeTabScreen } from './ui/tab-screens.ts'

interface DatabaseAccess {
  readonly databaseName: string
  readonly locks: JobLocks | null
}

export class SingleTabDatabaseOpener {
  private readonly page: Page
  private readonly pageLanguage: PageLanguage
  private readonly databaseAccess: DatabaseAccess

  constructor(page: Page, pageLanguage: PageLanguage, databaseAccess: DatabaseAccess) {
    this.page = page
    this.pageLanguage = pageLanguage
    this.databaseAccess = databaseAccess
  }

  async openEmpty(): Promise<JobDatabase> {
    const { databaseName, locks } = this.databaseAccess
    if (locks === null) {
      this.page.showUnlockedTabsWarning()
    }
    await this.waitForOtherTabs(new JobLock(locks, databaseName))
    const jobDatabase = await JobDatabase.open(window, databaseName)
    await jobDatabase.discardJob()
    return jobDatabase
  }

  private waitForOtherTabs(jobLock: JobLock): Promise<void> {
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
