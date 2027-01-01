import type { MigrationPlan, SkippedEntry } from '../engine/migration-plan.ts'
import type { PageLanguage } from '../i18n/page-language.ts'
import { localizedElement } from './localized-element.ts'
import { plainOrLongList, replaceList, type RowBuilder } from './long-list.ts'
import { unmigratedItemRow, unmigratedPlaylistRow } from './unmigrated-rows.ts'

export class SkippedList {
  readonly element = document.createElement('div')
  private readonly pageLanguage: PageLanguage
  private readonly listArea = document.createElement('div')

  constructor(pageLanguage: PageLanguage) {
    this.pageLanguage = pageLanguage
    this.element.append(localizedElement('h3', 'skipped.heading', pageLanguage), this.listArea)
  }

  show({ playlists, skippedEntries }: MigrationPlan): void {
    const { pageLanguage } = this
    const rowBuilders: readonly RowBuilder[] = [
      ...playlists.flatMap((playlist) =>
        playlist.kind === 'skipped'
          ? [() => unmigratedPlaylistRow(playlist.playlist.name, playlist.reason, pageLanguage)]
          : [],
      ),
      ...skippedEntries.map(
        (skippedEntry) => () =>
          unmigratedItemRow(this.place(skippedEntry), skippedEntry, pageLanguage),
      ),
    ]
    const list = plainOrLongList(pageLanguage.text('skipped.heading'), rowBuilders)
    replaceList(this.listArea, list)
    this.element.hidden = rowBuilders.length === 0
  }

  private place({ container }: SkippedEntry): string {
    return container.kind === 'playlist'
      ? container.name
      : this.pageLanguage.text(`category.${container.name}`)
  }
}
