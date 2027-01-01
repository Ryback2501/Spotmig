import type { DemoProblem } from '../src/fake/demo-problems.ts'
import type { DemoHistory, DemoStorage, DestinationWrite } from '../src/fake/demo-storage.ts'

export class MemoryDemoStorage implements DemoStorage {
  private readonly writes: DestinationWrite[] = []
  private readonly struckProblems = new Set<DemoProblem>()

  history(): Promise<DemoHistory> {
    return Promise.resolve(
      structuredClone({ writes: this.writes, struckProblems: [...this.struckProblems] }),
    )
  }

  saveWrite(write: DestinationWrite): Promise<void> {
    this.writes.push(structuredClone(write))
    return Promise.resolve()
  }

  saveStruckProblem(problem: DemoProblem): Promise<void> {
    this.struckProblems.add(problem)
    return Promise.resolve()
  }
}
