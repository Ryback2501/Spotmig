import type { MigrationJob } from '../../src/engine/migration.ts'
import { migratableEntries, type SnapshotEntry } from '../../src/engine/snapshot-entries.ts'
import type { FakeSpotify } from '../../src/fake/fake-spotify.ts'
import { categoryNameOf } from './selection-option.ts'

export const RETRY_OPTIONS = {
  'reject-item': { type: 'string' },
  'accept-on-retry': { type: 'boolean', default: false },
  'then-retry-failed': { type: 'boolean', default: false },
} as const

interface RetryValues {
  readonly 'reject-item'?: string | undefined
  readonly 'accept-on-retry': boolean
  readonly 'then-retry-failed': boolean
}

export interface RetryOptions {
  readonly refusedItemText: string | undefined
  readonly acceptsOnRetry: boolean
  readonly retriesFailedItems: boolean
}

interface NamedPosition {
  readonly name: string
  readonly position: number
}

export function retryOptions(values: RetryValues): RetryOptions {
  const {
    'reject-item': refusedItemText,
    'accept-on-retry': acceptsOnRetry,
    'then-retry-failed': retriesFailedItems,
  } = values
  if (acceptsOnRetry && (refusedItemText === undefined || !retriesFailedItems)) {
    throw new Error('--accept-on-retry needs --reject-item and --then-retry-failed')
  }
  return { refusedItemText, acceptsOnRetry, retriesFailedItems }
}

function namedPosition(text: string): NamedPosition {
  const [, name = '', digits = ''] = /^(.+):(\d+)$/.exec(text) ?? []
  if (digits === '') {
    throw new Error(`--reject-item needs "<playlist>":<n> or <category>:<n>, not "${text}"`)
  }
  return { name, position: Number(digits) }
}

function uriAt({ name, position }: NamedPosition, entries: readonly SnapshotEntry[]): string {
  const entry = migratableEntries(entries).find((candidate) => candidate.position === position)
  if (entry === undefined) {
    throw new Error(`--reject-item: position ${position} is not an item copied from "${name}"`)
  }
  return entry.item.uri
}

export function refuseItem(
  text: string,
  { playlists, categories }: MigrationJob,
  fakeSpotify: FakeSpotify,
): void {
  const refusedPosition = namedPosition(text)
  const { name } = refusedPosition
  const category = categories.find((planned) => planned.name === categoryNameOf(name))
  if (category !== undefined) {
    fakeSpotify.refuseSave(uriAt(refusedPosition, category.entries))
    return
  }
  const namedPlaylist = playlists.find(({ playlist }) => playlist.name === name)
  if (namedPlaylist?.kind !== 'to-copy') {
    throw new Error(`--reject-item: this command does not copy "${name}"`)
  }
  fakeSpotify.refuseAddition(name, uriAt(refusedPosition, namedPlaylist.entries))
}
