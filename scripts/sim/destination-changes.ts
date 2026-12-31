import { migratableEntries } from '../../src/engine/snapshot-entries.ts'
import type { PlaylistToCopy } from '../../src/engine/snapshot-playlists.ts'
import {
  type EntriesChange,
  entriesWithAddition,
  entriesWithRegionalTracks,
  entriesWithReplacement,
} from '../../src/fake/entry-changes.ts'

export const CHANGE_OPTIONS = {
  regional: { type: 'string' },
  'corrupt-destination': { type: 'string' },
  'add-to-destination': { type: 'string' },
  'edit-destination': { type: 'string' },
} as const

export interface ChangeValues {
  readonly regional?: string | undefined
  readonly 'corrupt-destination'?: string | undefined
  readonly 'add-to-destination'?: string | undefined
  readonly 'edit-destination'?: string | undefined
}

export interface DestinationChange {
  readonly playlistName: string
  readonly entriesChange: EntriesChange
}

interface NamedNumber {
  readonly playlistName: string
  readonly number: number
}

function namedNumber(text: string, optionName: string, minimum: number): NamedNumber {
  const [, playlistName = '', digits = ''] = /^(.+):(\d+)$/.exec(text) ?? []
  if (digits === '' || Number(digits) < minimum) {
    throw new Error(`${optionName} needs "<name>":<number from ${minimum}>, not "${text}"`)
  }
  return { playlistName, number: Number(digits) }
}

function copiedPlaylist(
  playlistName: string,
  optionName: string,
  playlists: readonly PlaylistToCopy[],
): PlaylistToCopy {
  const namedPlaylist = playlists.find(({ playlist }) => playlist.name === playlistName)
  if (namedPlaylist === undefined) {
    throw new Error(`${optionName}: this command does not copy a playlist called "${playlistName}"`)
  }
  return namedPlaylist
}

function regionalChange(text: string, playlists: readonly PlaylistToCopy[]): DestinationChange {
  const { playlistName, number: regionalCount } = namedNumber(text, '--regional', 1)
  const { entries } = copiedPlaylist(playlistName, '--regional', playlists)
  const trackCount = migratableEntries(entries).filter(({ item }) => item.type === 'track').length
  if (regionalCount > trackCount) {
    throw new Error(
      `--regional: only ${trackCount} tracks are copied from "${playlistName}", not ${regionalCount}`,
    )
  }
  return {
    playlistName,
    entriesChange: (copiedEntries) => entriesWithRegionalTracks(copiedEntries, regionalCount),
  }
}

function replacementChange(text: string, playlists: readonly PlaylistToCopy[]): DestinationChange {
  const optionName = '--corrupt-destination'
  const { playlistName, number: sourcePosition } = namedNumber(text, optionName, 0)
  const { entries } = copiedPlaylist(playlistName, optionName, playlists)
  const copiedIndex = migratableEntries(entries).findIndex(
    ({ position }) => position === sourcePosition,
  )
  if (copiedIndex === -1) {
    throw new Error(
      `${optionName}: position ${sourcePosition} is not an entry copied from "${playlistName}"`,
    )
  }
  return {
    playlistName,
    entriesChange: (copiedEntries) => entriesWithReplacement(copiedEntries, copiedIndex),
  }
}

function additionChange(
  playlistName: string,
  playlists: readonly PlaylistToCopy[],
): DestinationChange {
  copiedPlaylist(playlistName, '--add-to-destination', playlists)
  return { playlistName, entriesChange: entriesWithAddition }
}

export function editWhileInterrupted(
  playlistName: string,
  playlists: readonly PlaylistToCopy[],
): DestinationChange {
  copiedPlaylist(playlistName, '--edit-destination', playlists)
  return { playlistName, entriesChange: entriesWithAddition }
}

export function destinationChanges(
  values: ChangeValues,
  playlists: readonly PlaylistToCopy[],
): readonly DestinationChange[] {
  const {
    regional: regionalText,
    'corrupt-destination': replacementText,
    'add-to-destination': extendedPlaylistName,
  } = values
  return [
    ...(regionalText === undefined ? [] : [regionalChange(regionalText, playlists)]),
    ...(replacementText === undefined ? [] : [replacementChange(replacementText, playlists)]),
    ...(extendedPlaylistName === undefined
      ? []
      : [additionChange(extendedPlaylistName, playlists)]),
  ]
}
