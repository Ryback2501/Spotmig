import type { DemoProblem } from '../fake/demo-problems.ts'
import type { DemoHistory, DemoStorage } from '../fake/demo-storage.ts'
import type { AccountRequest } from '../spotify/http-client.ts'
import type { JobDatabase } from './job-database.ts'

export class IndexedDbDemoStorage implements DemoStorage {
  private readonly database: JobDatabase

  constructor(database: JobDatabase) {
    this.database = database
  }

  history(): Promise<DemoHistory> {
    return this.database.read(async (records) => ({
      writes: await records.pages('demo-write'),
      struckProblems: (await records.value('struck-demo-problems')) ?? [],
    }))
  }

  saveWrite(write: AccountRequest): Promise<void> {
    return this.database.change((records) => records.addPage('demo-write', write))
  }

  saveStruckProblem(problem: DemoProblem): Promise<void> {
    return this.database.change(async (records) => {
      const struckProblems = (await records.value('struck-demo-problems')) ?? []
      if (!struckProblems.includes(problem)) {
        await records.save('struck-demo-problems', [...struckProblems, problem])
      }
    })
  }
}
