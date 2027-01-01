import type { MigrationPlan, SkippedEntry } from '../engine/migration-plan.ts'
import type { PageLanguage } from '../i18n/page-language.ts'
import { localizedElement } from './localized-element.ts'
import { rowList } from './row-contents.ts'
import { unmigratedItemRow, unmigratedPlaylistRow } from './unmigrated-rows.ts'

export class SkippedList {
  readonly element = document.createElement('div')
  private readonly pageLanguage: PageLanguage
  private readonly rowList = rowList([])

  constructor(pageLanguage: PageLanguage) {
    this.pageLanguage = pageLanguage
    this.element.append(localizedElement('h3', 'skipped.heading', pageLanguage), this.rowList)
  }

  show({ playlists, skippedEntries }: MigrationPlan): void {
    const { pageLanguage } = this
    const rows = [
      ...playlists.flatMap((playlist) =>
        playlist.kind === 'skipped'
          ? [unmigratedPlaylistRow(playlist.playlist.name, playlist.reason, pageLanguage)]
          : [],
      ),
      ...skippedEntries.map((skippedEntry) =>
        unmigratedItemRow(this.place(skippedEntry), skippedEntry, pageLanguage),
      ),
    ]
    this.rowList.ariaLabel = pageLanguage.text('skipped.heading')
    this.rowList.replaceChildren(...rows)
    this.element.hidden = rows.length === 0
  }

  private place({ container }: SkippedEntry): string {
    return container.kind === 'playlist'
      ? container.name
      : this.pageLanguage.text(`category.${container.name}`)
  }
}
