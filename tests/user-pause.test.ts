import { describe, expect, it } from 'vitest'

import { SimulatedClock } from '../scripts/sim/simulated-clock.ts'
import type { AccountRequest, HttpResponse } from '../src/spotify/http-client.ts'
import { PausableClock } from '../src/spotify/pausable-clock.ts'
import { PausableHttpClient } from '../src/spotify/pausable-http-client.ts'
import { PausedByUserError, UserPause } from '../src/spotify/user-pause.ts'

const READ: AccountRequest = { method: 'GET', url: 'https://api.spotify.com/v1/me' }
const OK: HttpResponse = { status: 200, body: {} }

describe('UserPause', () => {
  it('stops nothing until it is requested', () => {
    const userPause = new UserPause()

    expect(() => {
      userPause.stopIfRequested()
    }).not.toThrow()
  })

  it('stops the job once it is requested', () => {
    const userPause = new UserPause()

    userPause.request()

    expect(() => {
      userPause.stopIfRequested()
    }).toThrow(PausedByUserError)
  })

  it('waits for postponing work to end, and gives its result', async () => {
    const userPause = new UserPause()
    userPause.request()

    const result = await userPause.postponeDuring(() => {
      userPause.stopIfRequested()
      return Promise.resolve('found')
    })

    expect(result).toBe('found')
    expect(() => {
      userPause.stopIfRequested()
    }).toThrow(PausedByUserError)
  })

  it('stops nothing any more once it is withdrawn', () => {
    const userPause = new UserPause()
    userPause.request()

    userPause.withdraw()

    expect(() => {
      userPause.stopEvenIfPostponed()
    }).not.toThrow()
  })

  it('stops the job after postponing work that failed', async () => {
    const userPause = new UserPause()
    userPause.request()

    await expect(
      userPause.postponeDuring(() => Promise.reject(new Error('the read failed'))),
    ).rejects.toThrow('the read failed')

    expect(() => {
      userPause.stopIfRequested()
    }).toThrow(PausedByUserError)
  })
})

describe('PausableHttpClient', () => {
  it('lets the current request finish, and sends no other', async () => {
    const userPause = new UserPause()
    const sentRequests: AccountRequest[] = []
    const httpClient = new PausableHttpClient(
      {
        send: (request) => {
          sentRequests.push(request)
          userPause.request()
          return Promise.resolve(OK)
        },
      },
      userPause,
    )

    expect(await httpClient.send(READ)).toEqual(OK)
    await expect(httpClient.send(READ)).rejects.toThrow(PausedByUserError)

    expect(sentRequests).toEqual([READ])
  })
})

describe('PausableClock', () => {
  it('waits the whole time when nobody pauses', async () => {
    const clock = new SimulatedClock()

    await new PausableClock(clock, new UserPause()).sleep(2500)

    expect(clock.now()).toBe(2500)
  })

  it('does not start a wait after a pause', async () => {
    const clock = new SimulatedClock()
    const userPause = new UserPause()
    userPause.request()

    await expect(new PausableClock(clock, userPause).sleep(2500)).rejects.toThrow(PausedByUserError)

    expect(clock.now()).toBe(0)
  })

  it('waits a few seconds for postponing work, but not longer', async () => {
    const clock = new SimulatedClock()
    const userPause = new UserPause()
    const pausableClock = new PausableClock(clock, userPause)
    userPause.request()

    await userPause.postponeDuring(() => pausableClock.sleep(8000))
    const longWait = userPause.postponeDuring(() => pausableClock.sleep(3_600_000))

    await expect(longWait).rejects.toThrow(PausedByUserError)
    expect(clock.now()).toBe(8000)
  })

  it('ends a long wait at once after a pause', async () => {
    const userPause = new UserPause()
    const clock = new SimulatedClock()
    const clockWithPause = {
      now: () => clock.now(),
      sleep: async (milliseconds: number) => {
        await clock.sleep(milliseconds)
        if (clock.now() >= 5050) {
          userPause.request()
        }
      },
    }

    await expect(new PausableClock(clockWithPause, userPause).sleep(3_600_000)).rejects.toThrow(
      PausedByUserError,
    )

    expect(clock.now()).toBeLessThanOrEqual(5150)
  })
})
