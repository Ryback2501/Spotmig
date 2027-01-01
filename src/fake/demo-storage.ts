import type { AccountRequest } from '../spotify/http-client.ts'
import type { DemoProblem } from './demo-problems.ts'

export interface DemoHistory {
  readonly writes: readonly AccountRequest[]
  readonly struckProblems: readonly DemoProblem[]
}

export interface DemoStorage {
  history(): Promise<DemoHistory>
  saveWrite(write: AccountRequest): Promise<void>
  saveStruckProblem(problem: DemoProblem): Promise<void>
}

export const NO_HISTORY: DemoHistory = { writes: [], struckProblems: [] }
