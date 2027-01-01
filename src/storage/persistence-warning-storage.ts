import type { JobDatabase } from './job-database.ts'

export class PersistenceWarningStorage {
  private readonly database: JobDatabase

  constructor(database: JobDatabase) {
    this.database = database
  }

  async hasOpenWarning(): Promise<boolean> {
    return (
      (await this.database.read((records) => records.value('open-persistence-warning'))) ?? false
    )
  }

  saveOpenWarning(): Promise<void> {
    return this.database.change((records) => records.save('open-persistence-warning', true))
  }

  deleteOpenWarning(): Promise<void> {
    return this.database.change((records) => records.delete('open-persistence-warning'))
  }
}
