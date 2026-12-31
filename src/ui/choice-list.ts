import type { Selection } from '../engine/selection.ts'
import type { SnapshotPlaylist } from '../engine/snapshot-playlists.ts'
import {
  CATEGORY_NAMES,
  type CategoryName,
  type SourceSnapshot,
} from '../engine/source-snapshot.ts'
import type { PageLanguage } from '../i18n/page-language.ts'
import { ChoiceRow } from './choice-row.ts'
import { entryCounts } from './entry-counts.ts'
import { localizedElement } from './localized-element.ts'
import { spotifyName } from './row-contents.ts'

type OwnedPlaylist = Exclude<SnapshotPlaylist, { readonly kind: 'to-follow' }>

function chosenKeys<Key>(rowByKey: ReadonlyMap<Key, ChoiceRow>): ReadonlySet<Key> {
  return new Set([...rowByKey].filter(([, { checkbox }]) => checkbox.checked).map(([key]) => key))
}

export class ChoiceList {
  readonly element = document.createElement('fieldset')
  private readonly pageLanguage: PageLanguage
  private readonly allPlaylistsRow: ChoiceRow
  private readonly playlistRowById: ReadonlyMap<string, ChoiceRow>
  private readonly categoryRowByName: ReadonlyMap<CategoryName, ChoiceRow>

  constructor(snapshot: SourceSnapshot, pageLanguage: PageLanguage, changed: () => void) {
    this.pageLanguage = pageLanguage
    const ownedPlaylists = snapshot.playlists.filter((playlist) => playlist.kind !== 'to-follow')
    this.allPlaylistsRow = this.allPlaylistsChoice(ownedPlaylists)
    this.playlistRowById = new Map(
      ownedPlaylists.map((owned) => [owned.playlist.id, this.playlistChoice(owned)]),
    )
    this.categoryRowByName = new Map(
      CATEGORY_NAMES.map((name) => [name, this.categoryChoice(name, snapshot)]),
    )
    this.element.className = 'choices'
    this.element.append(localizedElement('legend', 'review.choices', pageLanguage), this.rowList())
    this.element.addEventListener('change', ({ target }) => {
      if (target === this.allPlaylistsRow.checkbox) {
        const { checked } = this.allPlaylistsRow.checkbox
        this.choosePlaylists(() => checked)
      }
      this.showAllPlaylists()
      changed()
    })
    this.showAllPlaylists()
  }

  selection(): Selection {
    return {
      playlistIds: chosenKeys(this.playlistRowById),
      categoryNames: chosenKeys(this.categoryRowByName),
    }
  }

  chooseOnly(playlistId: string): void {
    this.choosePlaylists((id) => id === playlistId)
    for (const { checkbox } of this.categoryRowByName.values()) {
      checkbox.checked = false
    }
    this.showAllPlaylists()
  }

  showDetails(): void {
    for (const row of this.rows()) {
      row.showDetails()
    }
  }

  private choosePlaylists(isChosen: (playlistId: string) => boolean): void {
    for (const [playlistId, { checkbox }] of this.playlistRowById) {
      checkbox.checked = isChosen(playlistId)
    }
  }

  private showAllPlaylists(): void {
    const { checkbox } = this.allPlaylistsRow
    const chosenCount = chosenKeys(this.playlistRowById).size
    const playlistCount = this.playlistRowById.size
    checkbox.disabled = playlistCount === 0
    checkbox.checked = playlistCount > 0 && chosenCount === playlistCount
    checkbox.indeterminate = chosenCount > 0 && chosenCount < playlistCount
  }

  private rows(): readonly ChoiceRow[] {
    return [
      this.allPlaylistsRow,
      ...this.playlistRowById.values(),
      ...this.categoryRowByName.values(),
    ]
  }

  private rowList(): HTMLUListElement {
    const playlistList = document.createElement('ul')
    playlistList.className = 'row-list nested-rows'
    playlistList.role = 'list'
    playlistList.append(...[...this.playlistRowById.values()].map(({ element }) => element))
    this.allPlaylistsRow.element.append(playlistList)
    const list = document.createElement('ul')
    list.className = 'row-list'
    list.role = 'list'
    list.append(
      this.allPlaylistsRow.element,
      ...[...this.categoryRowByName.values()].map(({ element }) => element),
    )
    return list
  }

  private allPlaylistsChoice(ownedPlaylists: readonly OwnedPlaylist[]): ChoiceRow {
    const entries = ownedPlaylists.flatMap((owned) =>
      owned.kind === 'to-copy' ? owned.entries : [],
    )
    return new ChoiceRow({
      title: localizedElement('div', 'review.allPlaylists', this.pageLanguage),
      coverUrl: null,
      details: () => entryCounts(entries, this.pageLanguage),
    })
  }

  private playlistChoice(owned: OwnedPlaylist): ChoiceRow {
    return new ChoiceRow({
      title: spotifyName(owned.playlist.name),
      coverUrl: owned.playlist.coverUrl,
      details: () =>
        owned.kind === 'to-copy'
          ? entryCounts(owned.entries, this.pageLanguage)
          : [this.pageLanguage.text(`skipped.${owned.reason}`)],
    })
  }

  private categoryChoice(name: CategoryName, { categories }: SourceSnapshot): ChoiceRow {
    const { status, entries } = categories[name]
    const row = new ChoiceRow({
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
