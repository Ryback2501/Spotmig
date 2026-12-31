import type { Selection } from '../engine/selection.ts'
import type { SnapshotPlaylist } from '../engine/snapshot-playlists.ts'
import {
  CATEGORY_NAMES,
  type CategoryName,
  type SourceSnapshot,
} from '../engine/source-snapshot.ts'
import type { PageLanguage } from '../i18n/page-language.ts'
import { SelectionRow } from './selection-row.ts'
import { entryCounts } from './entry-counts.ts'
import { localizedElement } from './localized-element.ts'
import { rowList, spotifyName } from './row-contents.ts'

type OwnedPlaylist = Exclude<SnapshotPlaylist, { readonly kind: 'to-follow' }>

function selectedKeys<Key>(rowByKey: ReadonlyMap<Key, SelectionRow>): ReadonlySet<Key> {
  return new Set([...rowByKey].filter(([, { checkbox }]) => checkbox.checked).map(([key]) => key))
}

export class SelectionList {
  readonly element = document.createElement('fieldset')
  private readonly pageLanguage: PageLanguage
  private readonly allPlaylistsRow: SelectionRow
  private readonly playlistRowById: ReadonlyMap<string, SelectionRow>
  private readonly categoryRowByName: ReadonlyMap<CategoryName, SelectionRow>

  constructor(snapshot: SourceSnapshot, pageLanguage: PageLanguage, changed: () => void) {
    this.pageLanguage = pageLanguage
    const ownedPlaylists = snapshot.playlists.filter((playlist) => playlist.kind !== 'to-follow')
    this.allPlaylistsRow = this.newAllPlaylistsRow(ownedPlaylists)
    this.playlistRowById = new Map(
      ownedPlaylists.map((owned) => [owned.playlist.id, this.newPlaylistRow(owned)]),
    )
    this.categoryRowByName = new Map(
      CATEGORY_NAMES.map((name) => [name, this.newCategoryRow(name, snapshot)]),
    )
    this.element.className = 'option-group'
    this.element.append(
      localizedElement('legend', 'review.choices', pageLanguage),
      this.nestedRowList(),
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
      checkbox.checked = isSelected(playlistId)
    }
  }

  private refreshAllPlaylistsRow(): void {
    const { checkbox } = this.allPlaylistsRow
    const selectedCount = selectedKeys(this.playlistRowById).size
    const playlistCount = this.playlistRowById.size
    checkbox.disabled = playlistCount === 0
    checkbox.checked = playlistCount > 0 && selectedCount === playlistCount
    checkbox.indeterminate = selectedCount > 0 && selectedCount < playlistCount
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

  private newAllPlaylistsRow(ownedPlaylists: readonly OwnedPlaylist[]): SelectionRow {
    const entries = ownedPlaylists.flatMap((owned) =>
      owned.kind === 'to-copy' ? owned.entries : [],
    )
    return new SelectionRow({
      title: localizedElement('div', 'review.allPlaylists', this.pageLanguage),
      coverUrl: null,
      details: () => entryCounts(entries, this.pageLanguage),
    })
  }

  private newPlaylistRow(owned: OwnedPlaylist): SelectionRow {
    return new SelectionRow({
      title: spotifyName(owned.playlist.name),
      coverUrl: owned.playlist.coverUrl,
      details: () =>
        owned.kind === 'to-copy'
          ? entryCounts(owned.entries, this.pageLanguage)
          : [this.pageLanguage.text(`skipped.${owned.reason}`)],
    })
  }

  private newCategoryRow(name: CategoryName, { categories }: SourceSnapshot): SelectionRow {
    const { status, entries } = categories[name]
    const row = new SelectionRow({
      title: localizedElement('div', `category.${name}`, this.pageLanguage),
      coverUrl: null,
      details: () =>
        status === 'complete'
          ? entryCounts(entries, this.pageLanguage)
          : [this.pageLanguage.text('review.unavailable')],
    })
    if (status === 'unavailable') {
      row.makeUnavailable()
    }
    return row
  }
}
