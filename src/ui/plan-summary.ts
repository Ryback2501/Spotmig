import type { LikedOrder } from '../engine/library-migration.ts'
import { isEmptyPlan, type MigrationPlan } from '../engine/migration-plan.ts'
import type { PageLanguage } from '../i18n/page-language.ts'
import { mainButton } from './buttons.ts'

export class PlanSummary {
  readonly element = document.createElement('div')
  private readonly pageLanguage: PageLanguage
  private readonly totalLine = document.createElement('p')
  private readonly requestLine = document.createElement('p')
  private readonly startButton: HTMLButtonElement

  constructor(pageLanguage: PageLanguage, startMigration: () => void) {
    this.pageLanguage = pageLanguage
    this.startButton = mainButton('review.start', pageLanguage, startMigration)
    this.totalLine.className = 'plan-total'
    const liveRegion = document.createElement('div')
    liveRegion.role = 'status'
    liveRegion.append(this.totalLine, this.requestLine)
    this.element.className = 'plan-summary'
    this.element.append(liveRegion, this.startButton)
  }

  show(plan: MigrationPlan, likedOrder: LikedOrder): void {
    const { fast, exactOrder } = plan.requestEstimate
    const requestCount = likedOrder === 'fast' ? fast : exactOrder
    const isEmpty = isEmptyPlan(plan)
    this.totalLine.textContent = this.totalText(plan)
    this.requestLine.textContent = isEmpty
      ? this.pageLanguage.text('review.nothing')
      : this.pageLanguage.text('review.requests', {
          requests: this.pageLanguage.countText('count.requests', requestCount),
        })
    this.startButton.disabled = isEmpty
  }

  private totalText({ itemCount, skippedEntries }: MigrationPlan): string {
    const skippedCount = skippedEntries.length
    return this.pageLanguage.text('review.total', {
      items: this.pageLanguage.countText('count.items', itemCount),
      migratable: this.pageLanguage.countText('count.migratable', itemCount - skippedCount),
      skipped: this.pageLanguage.countText('count.skipped', skippedCount),
    })
  }
}
