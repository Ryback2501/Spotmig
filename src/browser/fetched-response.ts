import { type HttpResponse, NetworkError } from '../spotify/http-client.ts'

const ANSWER_TIMEOUT_MILLISECONDS = 30_000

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

async function completeResponse(url: string, request: RequestInit): Promise<HttpResponse> {
  const response = await fetch(url, {
    ...request,
    cache: 'no-store',
    signal: AbortSignal.timeout(ANSWER_TIMEOUT_MILLISECONDS),
  })
  const body = jsonOrText(await response.text())
  const retryAfter = response.headers.get('retry-after')
  const { status } = response
  return retryAfter === null ? { status, body } : { status, body, retryAfter }
}

export async function fetchedResponse(url: string, request: RequestInit): Promise<HttpResponse> {
  try {
    return await completeResponse(url, request)
  } catch (error) {
    if (error instanceof TypeError || error instanceof DOMException) {
      throw new NetworkError(`no answer from ${new URL(url).host}: ${error.message}`, {
        cause: error,
      })
    }
    throw error
  }
}
