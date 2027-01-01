import type { DemoProblem } from '../src/fake/demo-problems.ts'
import type { DemoHistory, DemoStorage } from '../src/fake/demo-storage.ts'
import type { AccountRequest } from '../src/spotify/http-client.ts'

export class MemoryDemoStorage implements DemoStorage {
  private readonly writes: AccountRequest[] = []
  private readonly struckProblems = new Set<DemoProblem>()

  history(): Promise<DemoHistory> {
    return Promise.resolve(
      structuredClone({ writes: this.writes, struckProblems: [...this.struckProblems] }),
    )
  }

  saveWrite(write: AccountRequest): Promise<void> {
    this.writes.push(structuredClone(write))
    return Promise.resolve()
  }

  saveStruckProblem(problem: DemoProblem): Promise<void> {
    this.struckProblems.add(problem)
    return Promise.resolve()
  }
}
