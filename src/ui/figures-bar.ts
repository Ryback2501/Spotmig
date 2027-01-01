import { type Figures, percentage } from '../engine/progress-figures.ts'
import type { PageLanguage } from '../i18n/page-language.ts'
import { ProgressBar } from './progress-bar.ts'
import { spotifyName } from './row-contents.ts'

export class FiguresBar {
  readonly element = document.createElement('div')
  private readonly pageLanguage: PageLanguage
  private readonly title = spotifyName('')
  private readonly progressBar: ProgressBar

  constructor(pageLanguage: PageLanguage) {
    this.pageLanguage = pageLanguage
    this.progressBar = new ProgressBar(pageLanguage)
    this.title.className = 'row-title'
    this.element.append(this.title, this.progressBar.element)
  }

  show(name: string, figures: Figures): void {
    this.title.textContent = name
    this.progressBar.show({
      name,
      counts: this.counts(figures),
      percentage: percentage(figures),
    })
  }

  private counts({ migratedCount, skippedCount, failedCount, totalCount }: Figures): string {
    return this.pageLanguage.text('migration.figures', {
      migrated: this.pageLanguage.countText('count.migrated', migratedCount),
      skipped: this.pageLanguage.countText('count.skipped', skippedCount),
      failed: this.pageLanguage.countText('count.failed', failedCount),
      total: this.pageLanguage.numberText(totalCount),
    })
  }
}
