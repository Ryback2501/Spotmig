import { SimulatedClock } from '../scripts/sim/simulated-clock.ts'
import { DestinationWrites } from '../src/engine/destination-writes.ts'
import { Backoff } from '../src/spotify/backoff.ts'
import { DestinationClient } from '../src/spotify/destination-client.ts'
import type { AccountHttpClient } from '../src/spotify/http-client.ts'
import { PausableHttpClient } from '../src/spotify/pausable-http-client.ts'
import { RetryingHttpClient } from '../src/spotify/retrying-http-client.ts'
import { StoredWait } from '../src/spotify/stored-wait.ts'
import { UserPause } from '../src/spotify/user-pause.ts'
import { MemoryJobStorage } from '../src/storage/memory-job-storage.ts'

export function destinationParts(httpClient: AccountHttpClient, userPause = new UserPause()) {
  const clock = new SimulatedClock()
  const storedWait = new StoredWait(clock, new MemoryJobStorage())
  const pausableHttpClient = new PausableHttpClient(httpClient, userPause)
  const destinationClient = new DestinationClient(
    new RetryingHttpClient(pausableHttpClient, storedWait, () => 0.5),
  )
  const backoff = new Backoff(storedWait, () => 0.5)
  const destinationWrites = new DestinationWrites(destinationClient, backoff, userPause)
  return { clock, destinationClient, destinationWrites, userPause }
}
