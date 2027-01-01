import type { HttpClient, HttpRequest, HttpResponse } from '../spotify/http-client.ts'
import { sendRequest } from './send-request.ts'

export class FetchHttpClient implements HttpClient {
  send({ method, url, accessToken, body }: HttpRequest): Promise<HttpResponse> {
    const authorization = `Bearer ${accessToken}`
    if (body === undefined) {
      return sendRequest(url, { method, headers: { authorization } })
    }
    return sendRequest(url, {
      method,
      headers: { authorization, 'content-type': 'application/json' },
      body: JSON.stringify(body),
    })
  }
}
