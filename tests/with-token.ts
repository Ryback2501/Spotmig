import type { AccountHttpClient, HttpClient } from '../src/spotify/http-client.ts'

export function withToken(httpClient: HttpClient, accessToken: string): AccountHttpClient {
  return { send: (request) => httpClient.send({ ...request, accessToken }) }
}
