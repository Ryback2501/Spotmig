import { type HttpResponse, NetworkError } from '../spotify/http-client.ts'

export const ANSWER_TIMEOUT_MILLISECONDS = 30_000

function jsonOrText(text: string): unknown {
  try {
    return text === '' ? null : JSON.parse(text)
  } catch (error) {
    if (error instanceof SyntaxError) {
      return text
    }
    throw error
  }
}

function timeoutOr(cancellation: AbortSignal | undefined): AbortSignal {
  const timeout = AbortSignal.timeout(ANSWER_TIMEOUT_MILLISECONDS)
  if (cancellation === undefined) {
    return timeout
  }
  const abortController = new AbortController()
  for (const signal of [timeout, cancellation]) {
    signal.addEventListener('abort', () => {
      abortController.abort(signal.reason)
    })
  }
  return abortController.signal
}

async function receiveResponse(url: string, request: RequestInit): Promise<HttpResponse> {
  const response = await fetch(url, { ...request, cache: 'no-store' })
  const body = jsonOrText(await response.text())
  const retryAfter = response.headers.get('retry-after')
  const { status } = response
  return retryAfter === null ? { status, body } : { status, body, retryAfter }
}

export async function sendRequest(
  url: string,
  request: RequestInit,
  cancellation?: AbortSignal,
): Promise<HttpResponse> {
  try {
    return await receiveResponse(url, { ...request, signal: timeoutOr(cancellation) })
  } catch (error) {
    if (error instanceof TypeError || error instanceof DOMException) {
      throw new NetworkError(`no answer from ${new URL(url).host}: ${error.message}`, {
        cause: error,
      })
    }
    throw error
  }
}
