import type { ProgressListener } from '../../src/engine/progress-update.ts'
import { demoAccount } from '../../src/fake/demo-account.ts'
import { demoDestination } from '../../src/fake/demo-destination.ts'
import type { FakeAccount } from '../../src/fake/fake-account.ts'
import type { Role } from '../../src/spotify/spotify-request.ts'
import type { TokenStorage } from '../../src/spotify/token-storage.ts'
import { MemoryTokenStorage } from '../../src/storage/memory-token-storage.ts'
import { InterruptingClock } from './interrupting-clock.ts'
import { type Interruption, InterruptionPoint } from './interruption-point.ts'
import { type JobStorages, openedJobStorages } from './job-storages.ts'
import { PausePoint } from './pause-point.ts'
import { progressLines } from './progress-lines.ts'
import type { RequestSelector } from './request-counter.ts'
import type { RunOptions } from './run-options.ts'
import { type Print, type SimulatedSpotify, simulatedSpotify } from './simulated-spotify.ts'

export interface SimulatedRun {
  readonly spotify: SimulatedSpotify
  readonly jobStorages: JobStorages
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

export async function printRecords({ jobStorages, print }: SimulatedRun): Promise<void> {
  const recordLines = (await jobStorages.simulatedDatabase?.recordLines()) ?? []
  recordLines.forEach(print)
}

function progressPrinter(print: Print): ProgressListener {
  let earlierText = ''
  return (update) => {
    const lines = progressLines(update)
    const text = lines.join('\n')
    if (text !== earlierText) {
      lines.forEach(print)
    }
    earlierText = text
  }
}

export async function simulatedRun(
  options: RunOptions,
  print: Print,
  { interruption, isInterruptedDuringWait = false, pauseSelector }: RunStops = {},
): Promise<SimulatedRun> {
  const spotify = simulatedSpotify(options, print)
  const source = demoAccount()
  const destination = options.usesSameAccount ? source : demoDestination()
  const signInAccount = (role: Role, accessToken: string): TokenStorage =>
    new MemoryTokenStorage(role, spotify.fakeTokens.signIn(role, accessToken))
  return {
    spotify,
    jobStorages: await openedJobStorages(options.storageKind),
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
