import type { HttpMethod } from '../spotify/http-client.ts'

interface RemovedEndpoint {
  readonly methods: readonly HttpMethod[]
  readonly path: RegExp
}

const REMOVED_ENDPOINTS: readonly RemovedEndpoint[] = [
  { methods: ['POST'], path: /^\/users\/[^/]+\/playlists$/ },
  { methods: ['GET', 'POST', 'PUT', 'DELETE'], path: /^\/playlists\/[^/]+\/tracks$/ },
  { methods: ['PUT'], path: /^\/me\/(tracks|albums|shows|episodes|audiobooks|following)$/ },
  { methods: ['PUT'], path: /^\/playlists\/[^/]+\/followers$/ },
]

export function isRemovedEndpoint(method: HttpMethod, path: string): boolean {
  return REMOVED_ENDPOINTS.some(
    (endpoint) => endpoint.methods.includes(method) && endpoint.path.test(path),
  )
}
