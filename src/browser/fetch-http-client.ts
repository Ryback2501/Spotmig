import type { HttpClient, HttpRequest, HttpResponse } from '../spotify/http-client.ts'
import { fetchedResponse } from './fetched-response.ts'

export class FetchHttpClient implements HttpClient {
  send({ method, url, accessToken, body }: HttpRequest): Promise<HttpResponse> {
    const authorization = `Bearer ${accessToken}`
    if (body === undefined) {
      return fetchedResponse(url, { method, headers: { authorization } })
    }
    return fetchedResponse(url, {
      method,
      headers: { authorization, 'content-type': 'application/json' },
      body: JSON.stringify(body),
    })
  }
}
