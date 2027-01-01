import { createServer, type RequestListener, type Server } from 'node:http'
import { text } from 'node:stream/consumers'

import { afterEach, describe, expect, it, vi } from 'vitest'

import { AnswerDeadline } from '../src/browser/answer-deadline.ts'
import { FetchFormClient } from '../src/browser/fetch-form-client.ts'
import { FetchHttpClient } from '../src/browser/fetch-http-client.ts'
import { PageVisibility } from '../src/browser/page-visibility.ts'
import { NetworkError } from '../src/spotify/http-client.ts'
import { HideablePage } from './hideable-page.ts'

interface ReceivedRequest {
  readonly method: string | undefined
  readonly url: string | undefined
  readonly authorization: string | undefined
  readonly contentType: string | undefined
  readonly body: string
}

const answerDeadline = new AnswerDeadline(new PageVisibility(new HideablePage()), 30_000)
const servers: Server[] = []

async function serverAddress(listener: RequestListener): Promise<string> {
  const server = createServer(listener)
  servers.push(server)
  await new Promise<void>((resolve) => {
    server.listen(0, '127.0.0.1', resolve)
  })
  const address = server.address()
  if (address === null || typeof address === 'string') {
    throw new Error(`the test server has no port: ${address}`)
  }
  return `http://127.0.0.1:${address.port}`
}

async function recordingServer(responseText = '{"id":"source"}') {
  const requests: ReceivedRequest[] = []
  const address = await serverAddress((request, response) => {
    void text(request).then((body) => {
      const { method, url, headers } = request
      const { authorization, 'content-type': contentType } = headers
      requests.push({ method, url, authorization, contentType, body })
      response.writeHead(200, { 'content-type': 'application/json' }).end(responseText)
    })
  })
  return { address, requests }
}

afterEach(() => {
  vi.restoreAllMocks()
  for (const server of servers.splice(0)) {
    server.closeAllConnections()
    server.close()
  }
})

describe('FetchHttpClient', () => {
  it('sends the access token, and gives the status and the body', async () => {
    const { address, requests } = await recordingServer()

    const response = await new FetchHttpClient(answerDeadline).send({
      method: 'GET',
      url: `${address}/v1/me?limit=50`,
      accessToken: 'access-1',
    })

    expect(response).toEqual({ status: 200, body: { id: 'source' } })
    expect(requests).toEqual([
      {
        method: 'GET',
        url: '/v1/me?limit=50',
        authorization: 'Bearer access-1',
        contentType: undefined,
        body: '',
      },
    ])
  })

  it('sends a body as JSON', async () => {
    const { address, requests } = await recordingServer()

    await new FetchHttpClient(answerDeadline).send({
      method: 'POST',
      url: `${address}/v1/me/playlists`,
      accessToken: 'access-1',
      body: { name: 'Canción', public: false },
    })

    expect(requests).toMatchObject([
      {
        method: 'POST',
        contentType: 'application/json',
        body: '{"name":"Canción","public":false}',
      },
    ])
  })

  it.each([
    ['', null],
    ['<h1>Bad gateway</h1>', '<h1>Bad gateway</h1>'],
  ])('accepts a response that is not JSON: "%s"', async (responseText, expectedBody) => {
    const { address } = await recordingServer(responseText)

    expect(
      await new FetchHttpClient(answerDeadline).send({
        method: 'PUT',
        url: address,
        accessToken: 'access-1',
      }),
    ).toEqual({ status: 200, body: expectedBody })
  })

  it('gives the status of a refusal, and for how long Spotify asks to wait', async () => {
    const address = await serverAddress((_request, response) => {
      response.writeHead(429, { 'retry-after': '7' }).end('{"error":{"status":429}}')
    })

    expect(
      await new FetchHttpClient(answerDeadline).send({
        method: 'GET',
        url: address,
        accessToken: 'access-1',
      }),
    ).toEqual({ status: 429, body: { error: { status: 429 } }, retryAfter: '7' })
  })

  it('works in a browser that cannot join abort signals', async () => {
    vi.spyOn(AbortSignal, 'any').mockImplementation(() => {
      throw new TypeError('AbortSignal.any is not a function')
    })
    const { address } = await recordingServer()

    expect(
      await new FetchHttpClient(answerDeadline).send({
        method: 'GET',
        url: address,
        accessToken: 'access-1',
      }),
    ).toMatchObject({ status: 200 })
  })

  it('has a network error when the connection is lost', async () => {
    const address = await serverAddress((request) => {
      request.socket.destroy()
    })

    await expect(
      new FetchHttpClient(answerDeadline).send({
        method: 'GET',
        url: address,
        accessToken: 'access-1',
      }),
    ).rejects.toBeInstanceOf(NetworkError)
  })

  it.each([
    ['there is no answer', ''],
    ['the answer stops halfway', '{"id":'],
  ])('has a network error when %s for 30 seconds', async (_name, firstText) => {
    const time = new AbortController()
    const timeout = vi.spyOn(AbortSignal, 'timeout').mockReturnValue(time.signal)
    const address = await serverAddress((_request, response) => {
      response.write(firstText)
      response.flushHeaders()
      setTimeout(() => {
        time.abort(new DOMException('too late', 'TimeoutError'))
      }, 50)
    })

    await expect(
      new FetchHttpClient(answerDeadline).send({
        method: 'GET',
        url: address,
        accessToken: 'access-1',
      }),
    ).rejects.toBeInstanceOf(NetworkError)

    expect(timeout).toHaveBeenCalledWith(30_000)
  })
})

describe('FetchHttpClient when the page is shown again', () => {
  it('closes the connection of a request that has no answer, and has a network error', async () => {
    const page = new HideablePage()
    const fetchHttpClient = new FetchHttpClient(
      new AnswerDeadline(new PageVisibility(page), 30_000),
    )
    const connectionClosed = vi.fn()
    let noteArrival: () => void = () => undefined
    const arrival = new Promise<void>((resolve) => {
      noteArrival = resolve
    })
    const address = await serverAddress((request) => {
      request.socket.on('close', connectionClosed)
      noteArrival()
    })
    const answer = fetchHttpClient.send({ method: 'POST', url: address, accessToken: 'access-1' })
    const failure = expect(answer).rejects.toBeInstanceOf(NetworkError)
    await arrival

    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    page.hide()
    page.show()
    vi.advanceTimersByTime(30_000)
    vi.useRealTimers()

    await failure
    await expect(answer).rejects.toThrow('127.0.0.1')
    await vi.waitFor(() => {
      expect(connectionClosed).toHaveBeenCalled()
    })
  })
})

describe('FetchFormClient', () => {
  it('sends the form without an access token', async () => {
    const { address, requests } = await recordingServer('{"access_token":"access-1"}')

    const response = await new FetchFormClient().post({
      url: `${address}/api/token`,
      form: { grant_type: 'refresh_token', refresh_token: 'a+b&c' },
    })

    expect(response).toEqual({ status: 200, body: { access_token: 'access-1' } })
    expect(requests).toEqual([
      {
        method: 'POST',
        url: '/api/token',
        authorization: undefined,
        contentType: 'application/x-www-form-urlencoded;charset=UTF-8',
        body: 'grant_type=refresh_token&refresh_token=a%2Bb%26c',
      },
    ])
  })
})
