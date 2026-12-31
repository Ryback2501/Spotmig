import {
  sourceSnapshot,
  type SourceSnapshot,
  takeSourceSnapshot,
} from '../../src/engine/source-snapshot.ts'
import { demoAccount } from '../../src/fake/demo-account.ts'
import type { HttpClient } from '../../src/spotify/http-client.ts'
import { SourceClient } from '../../src/spotify/source-client.ts'
import { MemorySnapshotStorage } from '../../src/storage/memory-snapshot-storage.ts'
import { InterruptingHttpClient, SimulatedInterruption } from './interrupting-http-client.ts'
import type { Print } from './simulated-spotify.ts'

export async function simulatedSnapshot(
  httpClient: HttpClient,
  print: Print,
  lastRequestNumber = Infinity,
): Promise<SourceSnapshot> {
  const { accessToken } = demoAccount()
  const interruptingHttpClient = new InterruptingHttpClient(httpClient, lastRequestNumber)
  const snapshotStorage = new MemorySnapshotStorage()
  try {
    await takeSourceSnapshot(new SourceClient(interruptingHttpClient, accessToken), snapshotStorage)
  } catch (error) {
    if (!(error instanceof SimulatedInterruption)) {
      throw error
    }
    print(`${error.message}: a fresh engine continues`)
    await takeSourceSnapshot(new SourceClient(httpClient, accessToken), snapshotStorage)
  }
  return sourceSnapshot(snapshotStorage)
}
