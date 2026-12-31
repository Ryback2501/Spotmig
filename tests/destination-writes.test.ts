import { describe, expect, it, vi } from 'vitest'

import type { AccountHttpClient, HttpResponse } from '../src/spotify/http-client.ts'
import { NetworkError } from '../src/spotify/http-client.ts'
import { SignInNeededError } from '../src/spotify/signed-in-account.ts'
import type { SpotifyRequest } from '../src/spotify/spotify-request.ts'
import { TokenRefreshError } from '../src/spotify/token-refresh.ts'
import { PausedByUserError, UserPause } from '../src/spotify/user-pause.ts'
import { destinationParts } from './destination-parts.ts'

const WRITE: SpotifyRequest = { method: 'PUT', path: '/me/library' }
const SAVED: HttpResponse = { status: 200, body: 'saved' }
const LOST = new NetworkError('the connection dropped')

function clientAnswering(...outcomes: readonly (HttpResponse | NetworkError)[]) {
  const send = vi.fn<AccountHttpClient['send']>(() => Promise.resolve(SAVED))
  for (const outcome of outcomes) {
    send.mockImplementationOnce(() =>
      outcome instanceof NetworkError ? Promise.reject(outcome) : Promise.resolve(outcome),
    )
  }
  return { send }
}

function resultFinding(foundValue: string | null) {
  return {
    confirmedResult: (body: unknown) => `confirmed ${String(body)}`,
    findResult: vi.fn(() => Promise.resolve(foundValue)),
  }
}

describe('DestinationWrites', () => {
  it('gives the confirmed result, and looks for nothing', async () => {
    const httpClient = clientAnswering(SAVED)
    const result = resultFinding(null)

    const written = await destinationParts(httpClient).destinationWrites.send(WRITE, result)

    expect(written).toBe('confirmed saved')
    expect(result.findResult).not.toHaveBeenCalled()
  })

  it.each([
    ['a network error', LOST],
    ['a 503', { status: 503, body: {} }],
  ])('gives what it finds after %s, and does not send again', async (_name, outcome) => {
    const httpClient = clientAnswering(outcome)

    const { destinationWrites } = destinationParts(httpClient)
    const written = await destinationWrites.send(WRITE, resultFinding('found'))

    expect(written).toBe('found')
    expect(httpClient.send).toHaveBeenCalledOnce()
  })

  it('sends again after a wait when it finds nothing', async () => {
    const httpClient = clientAnswering(LOST)

    const { clock, destinationWrites } = destinationParts(httpClient)
    const written = await destinationWrites.send(WRITE, resultFinding(null))

    expect(written).toBe('confirmed saved')
    expect(httpClient.send).toHaveBeenCalledTimes(2)
    expect(clock.now()).toBe(500)
  })

  it('gives up after 5 uncertain attempts', async () => {
    const httpClient = clientAnswering(LOST, LOST, LOST, LOST, LOST)
    const result = resultFinding(null)

    const { destinationWrites } = destinationParts(httpClient)

    await expect(destinationWrites.send(WRITE, result)).rejects.toThrow(LOST)
    expect(httpClient.send).toHaveBeenCalledTimes(5)
    expect(result.findResult).toHaveBeenCalledTimes(4)
  })

  it('looks for nothing after a refusal', async () => {
    const httpClient = clientAnswering({ status: 403, body: {} })
    const result = resultFinding('found')

    const { destinationWrites } = destinationParts(httpClient)

    await expect(destinationWrites.send(WRITE, result)).rejects.toThrow(/403/)
    expect(result.findResult).not.toHaveBeenCalled()
  })
})

describe('DestinationWrites with a write that was certainly not applied', () => {
  it.each<[string, Error]>([
    ['a pause by the user', new PausedByUserError()],
    ['a sign-in that is needed', new SignInNeededError('DESTINATION')],
    ['a failed refresh', new TokenRefreshError('refreshing failed', LOST)],
  ])('says so after %s', async (_name, error) => {
    const { destinationWrites } = destinationParts({ send: () => Promise.reject(error) })
    const result = { ...resultFinding(null), notApplied: vi.fn(() => Promise.resolve()) }

    await expect(destinationWrites.send(WRITE, result)).rejects.toThrow(error)

    expect(result.notApplied).toHaveBeenCalledOnce()
  })

  it.each<[string, Error]>([
    ['5 uncertain attempts', LOST],
    ['an error it does not know', new Error('the engine stopped')],
  ])('does not say so after %s', async (_name, error) => {
    const { destinationWrites } = destinationParts({ send: () => Promise.reject(error) })
    const result = { ...resultFinding(null), notApplied: vi.fn(() => Promise.resolve()) }

    await expect(destinationWrites.send(WRITE, result)).rejects.toThrow(error)

    expect(result.notApplied).not.toHaveBeenCalled()
  })
})

describe('DestinationWrites paused during a write whose response is lost', () => {
  function pausedWrite() {
    const userPause = new UserPause()
    const send = vi.fn<AccountHttpClient['send']>(({ method }) => {
      if (method === 'GET') {
        return Promise.resolve({ status: 200, body: 'read' })
      }
      userPause.request()
      return Promise.reject(LOST)
    })
    return { send, ...destinationParts({ send }, userPause) }
  }

  it('still reads what was applied, and gives it', async () => {
    const { destinationWrites, destinationClient, userPause } = pausedWrite()

    const written = await destinationWrites.send(WRITE, {
      confirmedResult: String,
      findResult: async () => String(await destinationClient.send({ method: 'GET', path: '/me' })),
    })

    expect(written).toBe('read')
    expect(() => {
      userPause.stopIfRequested()
    }).toThrow(PausedByUserError)
  })

  it('does not send again when nothing was applied', async () => {
    const { destinationWrites, send } = pausedWrite()

    await expect(destinationWrites.send(WRITE, resultFinding(null))).rejects.toThrow(
      PausedByUserError,
    )

    expect(send).toHaveBeenCalledOnce()
  })
})
