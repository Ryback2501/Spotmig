import type { Role } from '../../src/spotify/spotify-request.ts'

const ROLE_BY_NAME: ReadonlyMap<string, Role> = new Map<string, Role>([
  ['source', 'SOURCE'],
  ['destination', 'DESTINATION'],
])

export function roleNamed(roleName: string): Role | undefined {
  return ROLE_BY_NAME.get(roleName)
}
