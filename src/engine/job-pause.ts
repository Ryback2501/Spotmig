import type { Role } from '../spotify/spotify-request.ts'

export type JobPause =
  | {
      readonly state: 'paused-rate-limit' | 'quota-exhausted'
      readonly notBefore: number | null
    }
  | { readonly state: 'paused-connection' }
  | { readonly state: 'paused-forbidden'; readonly role: Role }
  | { readonly state: 'paused-error'; readonly status: number }

export function jobPause(error: unknown, now: number): JobPause | null {
  throw new Error(`not implemented: the pause for ${String(error)} at ${now}`)
}
