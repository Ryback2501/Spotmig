import type { JobStorage } from '../../src/engine/job-storage.ts'
import type { ProgressListener } from '../../src/engine/progress-update.ts'
import { demoAccount } from '../../src/fake/demo-account.ts'
import { demoDestination } from '../../src/fake/demo-destination.ts'
import type { FakeAccount } from '../../src/fake/fake-account.ts'
import type { Role } from '../../src/spotify/spotify-request.ts'
import type { TokenStorage } from '../../src/spotify/token-storage.ts'
import { MemoryJobStorage } from '../../src/storage/memory-job-storage.ts'
import { MemoryTokenStorage } from '../../src/storage/memory-token-storage.ts'
import { InterruptingClock } from './interrupting-clock.ts'
import { type Interruption, InterruptionPoint } from './interruption-point.ts'
import { PausePoint } from './pause-point.ts'
import { progressLines } from './progress-lines.ts'
import type { RequestSelector } from './request-counter.ts'
import type { RunOptions } from './run-options.ts'
import { type Print, type SimulatedSpotify, simulatedSpotify } from './simulated-spotify.ts'

export interface SimulatedRun {
  readonly spotify: SimulatedSpotify
  readonly jobStorage: JobStorage
  readonly tokenStorageByRole: Readonly<Record<Role, TokenStorage>>
  readonly interruptionPoint: InterruptionPoint
  readonly interruptingClock: InterruptingClock | undefined
  readonly pausePoint: PausePoint
  readonly printsTokens: boolean
  readonly progressListener: ProgressListener
  readonly print: Print
}

export interface RunStops {
  readonly interruption?: Interruption | undefined
  readonly isInterruptedDuringWait?: boolean
  readonly pauseSelector?: RequestSelector | undefined
}

export async function signInAgain(
  { spotify, tokenStorageByRole }: SimulatedRun,
  role: Role,
  { accessToken }: FakeAccount,
): Promise<void> {
  await tokenStorageByRole[role].saveTokens(spotify.fakeTokens.signIn(role, accessToken))
}

function progressPrinter(print: Print): ProgressListener {
  return (update) => {
    progressLines(update).forEach(print)
  }
}

export function simulatedRun(
  options: RunOptions,
  print: Print,
  { interruption, isInterruptedDuringWait = false, pauseSelector }: RunStops = {},
): SimulatedRun {
  const spotify = simulatedSpotify(options, print)
  const source = demoAccount()
  const destination = options.usesSameAccount ? source : demoDestination()
  const signInAccount = (role: Role, accessToken: string): TokenStorage =>
    new MemoryTokenStorage(role, spotify.fakeTokens.signIn(role, accessToken))
  return {
    spotify,
    jobStorage: new MemoryJobStorage(),
    tokenStorageByRole: {
      SOURCE: signInAccount('SOURCE', source.accessToken),
      DESTINATION: signInAccount('DESTINATION', destination.accessToken),
    },
    interruptionPoint: new InterruptionPoint(interruption, spotify.runPhase),
    interruptingClock: isInterruptedDuringWait ? new InterruptingClock(spotify.clock) : undefined,
    pausePoint: new PausePoint(pauseSelector, spotify.runPhase),
    printsTokens: options.tokenOptions.printsTokens,
    progressListener: options.printsProgress ? progressPrinter(print) : () => undefined,
    print,
  }
}
