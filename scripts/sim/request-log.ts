import type { FakeTokens } from '../../src/fake/fake-tokens.ts'
import type { Clock } from '../../src/spotify/clock.ts'

export interface RequestLog {
  readonly fakeTokens: FakeTokens
  readonly clock: Clock
  readonly print: (line: string) => void
}
