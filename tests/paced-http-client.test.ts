import { describe, expect, it } from 'vitest'

import { SimulatedClock } from '../scripts/sim/simulated-clock.ts'
import type { HttpClient, HttpRequest, HttpResponse } from '../src/spotify/http-client.ts'
import { PacedHttpClient } from '../src/spotify/paced-http-client.ts'

const REQUEST: HttpRequest = {
  method: 'GET',
  url: 'https://api.spotify.com/v1/me',
  accessToken: 'source-token',
}

class SlowHttpClient implements HttpClient {
  readonly events: string[] = []
  private readonly clock: SimulatedClock

  constructor(clock: SimulatedClock) {
    this.clock = clock
  }

  async send(): Promise<HttpResponse> {
    this.events.push(`start ${this.clock.now()}`)
    await this.clock.sleep(30)
    this.events.push(`end ${this.clock.now()}`)
    return { status: 200, body: {} }
  }
}

describe('PacedHttpClient', () => {
  it('sends one request at a time, with the gap after each one', async () => {
    const clock = new SimulatedClock()
    const slowHttpClient = new SlowHttpClient(clock)
    const httpClient = new PacedHttpClient(slowHttpClient, clock, 100)

    await Promise.all([httpClient.send(REQUEST), httpClient.send(REQUEST)])

    expect(slowHttpClient.events).toEqual(['start 0', 'end 30', 'start 130', 'end 160'])
  })

  it('never waits longer than the gap, even when the clock is set back', async () => {
    const clock = new SimulatedClock()
    const slowHttpClient = new SlowHttpClient(clock)
    const httpClient = new PacedHttpClient(slowHttpClient, clock, 100)
    await httpClient.send(REQUEST)
    await clock.sleep(-1000)

    await httpClient.send(REQUEST)

    expect(slowHttpClient.events).toEqual(['start 0', 'end 30', 'start -870', 'end -840'])
  })

  it('keeps sending after a request that failed', async () => {
    let isFirst = true
    const httpClient = new PacedHttpClient(
      {
        send: () => {
          const response = isFirst
            ? Promise.reject(new Error('network down'))
            : Promise.resolve({ status: 200, body: {} })
          isFirst = false
          return response
        },
      },
      new SimulatedClock(),
      100,
    )

    await expect(httpClient.send(REQUEST)).rejects.toThrow('network down')
    await expect(httpClient.send(REQUEST)).resolves.toMatchObject({ status: 200 })
  })
})
