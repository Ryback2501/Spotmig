import type { MigrationPlan, SkippedEntry } from '../engine/migration-plan.ts'
import type { SnapshotPlaylist } from '../engine/snapshot-playlists.ts'
import type { PageLanguage } from '../i18n/page-language.ts'
import { localizedElement } from './localized-element.ts'
import { rowTexts, spotifyName } from './row-contents.ts'

function skippedRow(title: string, details: readonly string[]): HTMLLIElement {
  const detail = document.createElement('div')
  detail.append(
    ...details.map((detailText) => {
      const line = document.createElement('div')
      line.textContent = detailText
      return line
    }),
  )
  const row = document.createElement('li')
  row.className = 'skipped-row'
  row.append(rowTexts(spotifyName(title), detail))
  return row
}

export class SkippedList {
  readonly element = document.createElement('div')
  private readonly pageLanguage: PageLanguage
  private readonly rowList = document.createElement('ul')

  constructor(pageLanguage: PageLanguage) {
    this.pageLanguage = pageLanguage
    this.rowList.className = 'row-list'
    this.rowList.role = 'list'
    this.element.append(localizedElement('h3', 'skipped.heading', pageLanguage), this.rowList)
  }

  show({ playlists, skippedEntries }: MigrationPlan): void {
    const rows = [
      ...playlists.flatMap((playlist) => this.playlistRows(playlist)),
      ...skippedEntries.map((skippedEntry) => this.entryRow(skippedEntry)),
    ]
    this.rowList.ariaLabel = this.pageLanguage.text('skipped.heading')
    this.rowList.replaceChildren(...rows)
    this.element.hidden = rows.length === 0
  }

  private playlistRows(snapshotPlaylist: SnapshotPlaylist): readonly HTMLLIElement[] {
    if (snapshotPlaylist.kind !== 'skipped') {
      return []
    }
    const { playlist, reason } = snapshotPlaylist
    const reasonText = this.pageLanguage.text(`skipped.${reason}`)
    return [skippedRow(playlist.name, [this.pageLanguage.text('skipped.playlist'), reasonText])]
  }

  private entryRow({ container, position, itemName, reason }: SkippedEntry): HTMLLIElement {
    const { pageLanguage } = this
    const place =
      container.kind === 'playlist'
        ? container.name
        : pageLanguage.text(`category.${container.name}`)
    return skippedRow(itemName ?? pageLanguage.text('skipped.unnamed'), [
      pageLanguage.text('skipped.place', {
        place,
        position: pageLanguage.numberText(position + 1),
      }),
      pageLanguage.text(`skipped.${reason}`),
    ])
  }
}
