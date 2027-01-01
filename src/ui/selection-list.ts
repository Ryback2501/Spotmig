import type { JobLibrary } from '../engine/job-library.ts'
import type { Selection } from '../engine/selection.ts'
import type { SnapshotEntry } from '../engine/snapshot-entries.ts'
import type { SnapshotPlaylist } from '../engine/snapshot-playlists.ts'
import { CATEGORY_NAMES, type CategoryName } from '../engine/source-snapshot.ts'
import type { PageLanguage } from '../i18n/page-language.ts'
import { SelectionRow } from './selection-row.ts'
import { entryCounts } from './entry-counts.ts'
import { EntryDialog } from './entry-dialog.ts'
import { localizedElement } from './localized-element.ts'
import { rowList, spotifyName } from './row-contents.ts'

type OwnedPlaylist = Exclude<SnapshotPlaylist, { readonly kind: 'to-follow' }>

function selectedKeys<Key>(rowByKey: ReadonlyMap<Key, SelectionRow>): ReadonlySet<Key> {
  return new Set([...rowByKey].filter(([, { checkbox }]) => checkbox.checked).map(([key]) => key))
}

export class SelectionList {
  readonly element = document.createElement('fieldset')
  private readonly pageLanguage: PageLanguage
  private readonly entryDialog: EntryDialog
  private readonly allPlaylistsRow: SelectionRow
  private readonly playlistRowById: ReadonlyMap<string, SelectionRow>
  private readonly categoryRowByName: ReadonlyMap<CategoryName, SelectionRow>

  constructor(jobLibrary: JobLibrary, pageLanguage: PageLanguage, changed: () => void) {
    this.pageLanguage = pageLanguage
    this.entryDialog = new EntryDialog(pageLanguage)
    const ownedPlaylists = jobLibrary.snapshot.playlists.filter(
      (playlist) => playlist.kind !== 'to-follow',
    )
    const { playlistIds } = jobLibrary.unprocessed
    this.allPlaylistsRow = this.newAllPlaylistsRow(
      ownedPlaylists,
      ownedPlaylists.filter(({ playlist }) => playlistIds.has(playlist.id)),
    )
    this.playlistRowById = new Map(
      ownedPlaylists.map((owned) => [
        owned.playlist.id,
        this.newPlaylistRow(owned, playlistIds.has(owned.playlist.id)),
      ]),
    )
    this.categoryRowByName = new Map(
      CATEGORY_NAMES.map((name) => [name, this.newCategoryRow(name, jobLibrary)]),
    )
    this.element.className = 'option-group'
    this.element.append(
      localizedElement('legend', 'review.choices', pageLanguage),
      this.nestedRowList(),
      this.entryDialog.element,
    )
    this.element.addEventListener('change', ({ target }) => {
      if (target === this.allPlaylistsRow.checkbox) {
        const { checked } = this.allPlaylistsRow.checkbox
        this.selectPlaylists(() => checked)
      }
      this.refreshAllPlaylistsRow()
      changed()
    })
    this.refreshAllPlaylistsRow()
  }

  selection(): Selection {
    return {
      playlistIds: selectedKeys(this.playlistRowById),
      categoryNames: selectedKeys(this.categoryRowByName),
    }
  }

  selectOnly(playlistId: string): void {
    this.selectPlaylists((id) => id === playlistId)
    for (const { checkbox } of this.categoryRowByName.values()) {
      checkbox.checked = false
    }
    this.refreshAllPlaylistsRow()
  }

  showDetails(): void {
    for (const row of this.rows()) {
      row.showDetails()
    }
  }

  private selectPlaylists(isSelected: (playlistId: string) => boolean): void {
    for (const [playlistId, { checkbox }] of this.playlistRowById) {
      checkbox.checked = !checkbox.disabled && isSelected(playlistId)
    }
  }

  private refreshAllPlaylistsRow(): void {
    const { checkbox } = this.allPlaylistsRow
    const selectedCount = selectedKeys(this.playlistRowById).size
    const selectableCount = [...this.playlistRowById.values()].filter(
      (row) => !row.checkbox.disabled,
    ).length
    checkbox.checked = selectableCount > 0 && selectedCount === selectableCount
    checkbox.indeterminate = selectedCount > 0 && selectedCount < selectableCount
  }

  private rows(): readonly SelectionRow[] {
    return [
      this.allPlaylistsRow,
      ...this.playlistRowById.values(),
      ...this.categoryRowByName.values(),
    ]
  }

  private nestedRowList(): HTMLUListElement {
    const playlistList = rowList([...this.playlistRowById.values()].map(({ element }) => element))
    playlistList.classList.add('nested-rows')
    this.allPlaylistsRow.element.append(playlistList)
    const categoryRows = [...this.categoryRowByName.values()].map(({ element }) => element)
    return rowList([this.allPlaylistsRow.element, ...categoryRows])
  }

  private newAllPlaylistsRow(
    ownedPlaylists: readonly OwnedPlaylist[],
    unprocessedPlaylists: readonly OwnedPlaylist[],
  ): SelectionRow {
    const areAllProcessed = ownedPlaylists.length > 0 && unprocessedPlaylists.length === 0
    const countedPlaylists = areAllProcessed ? ownedPlaylists : unprocessedPlaylists
    const entries = countedPlaylists.flatMap((owned) =>
      owned.kind === 'to-copy' ? owned.entries : [],
    )
    return new SelectionRow(
      {
        title: localizedElement('div', 'review.allPlaylists', this.pageLanguage),
        coverUrl: null,
        isSelectable: unprocessedPlaylists.length > 0,
        open: null,
        details: () =>
          areAllProcessed ? this.processedDetails(entries) : this.unprocessedDetails(entries),
      },
      this.pageLanguage,
    )
  }

  private newPlaylistRow(owned: OwnedPlaylist, isUnprocessed: boolean): SelectionRow {
    return new SelectionRow(
      {
        title: spotifyName(owned.playlist.name),
        coverUrl: owned.playlist.coverUrl,
        isSelectable: isUnprocessed,
        open: this.entryOpener(
          () => owned.playlist.name,
          owned.kind === 'to-copy' ? owned.entries : [],
        ),
        details: () => {
          if (owned.kind === 'skipped') {
            return [this.pageLanguage.text(`reason.${owned.reason}`)]
          }
          return isUnprocessed
            ? this.unprocessedDetails(owned.entries)
            : this.processedDetails(owned.entries)
        },
      },
      this.pageLanguage,
    )
  }

  private newCategoryRow(name: CategoryName, { snapshot, unprocessed }: JobLibrary): SelectionRow {
    const { status, entries } = snapshot.categories[name]
    const isUnprocessed = unprocessed.categoryNames.has(name)
    return new SelectionRow(
      {
        title: localizedElement('div', `category.${name}`, this.pageLanguage),
        coverUrl: null,
        isSelectable: isUnprocessed && status === 'complete',
        open: this.entryOpener(() => this.pageLanguage.text(`category.${name}`), entries),
        details: () => {
          if (status === 'unavailable') {
            return [this.pageLanguage.text('review.unavailable')]
          }
          return isUnprocessed ? this.unprocessedDetails(entries) : this.processedDetails(entries)
        },
      },
      this.pageLanguage,
    )
  }

  private entryOpener(name: () => string, entries: readonly SnapshotEntry[]): (() => void) | null {
    return entries.length === 0
      ? null
      : () => {
          this.entryDialog.show(name(), entries)
        }
  }

  private unprocessedDetails(entries: readonly SnapshotEntry[]): readonly string[] {
    return entryCounts(entries, this.pageLanguage)
  }

  private processedDetails(entries: readonly SnapshotEntry[]): readonly string[] {
    return [
      this.pageLanguage.text('jobStep.processed'),
      this.pageLanguage.countText('count.items', entries.length),
    ]
  }
}
