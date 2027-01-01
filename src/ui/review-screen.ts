import type { LikedOrder } from '../engine/library-migration.ts'
import { type MigrationPlan, migrationPlan } from '../engine/migration-plan.ts'
import type { SourceSnapshot } from '../engine/source-snapshot.ts'
import type { PageLanguage } from '../i18n/page-language.ts'
import { SelectionList } from './selection-list.ts'
import { LikedOrderOptions } from './liked-order-options.ts'
import { PlanSummary } from './plan-summary.ts'
import { playlistSuggestion } from './playlist-suggestion.ts'
import { screenPanel } from './screen-panel.ts'
import { SkippedList } from './skipped-list.ts'

type MigrationStart = (plan: MigrationPlan, likedOrder: LikedOrder) => void

export class ReviewScreen {
  readonly element: HTMLElement
  private readonly snapshot: SourceSnapshot
  private readonly pageLanguage: PageLanguage
  private readonly selectionList: SelectionList
  private readonly likedOrderOptions: LikedOrderOptions
  private readonly planSummary: PlanSummary
  private readonly skippedList: SkippedList

  constructor(
    snapshot: SourceSnapshot,
    pageLanguage: PageLanguage,
    startMigration: MigrationStart,
  ) {
    this.snapshot = snapshot
    this.pageLanguage = pageLanguage
    const showPlan = (): void => {
      this.showPlan()
    }
    this.selectionList = new SelectionList(snapshot, pageLanguage, showPlan)
    this.likedOrderOptions = new LikedOrderOptions(pageLanguage, showPlan)
    this.planSummary = new PlanSummary(pageLanguage, () => {
      startMigration(this.plan(), this.likedOrderOptions.likedOrder())
    })
    this.skippedList = new SkippedList(pageLanguage)
    this.element = screenPanel('review.heading', pageLanguage)
    this.element.append(
      ...this.suggestions(),
      this.selectionList.element,
      this.likedOrderOptions.element,
      this.planSummary.element,
      this.skippedList.element,
    )
    pageLanguage.follow(() => {
      this.selectionList.showDetails()
      this.showPlan()
    })
  }

  private suggestions(): readonly HTMLElement[] {
    const { suggestedPlaylist } = this.plan()
    if (suggestedPlaylist === null) {
      return []
    }
    const selectSuggestion = (): void => {
      this.selectionList.selectOnly(suggestedPlaylist.playlist.id)
      this.showPlan()
    }
    return [playlistSuggestion(suggestedPlaylist, this.pageLanguage, selectSuggestion)]
  }

  private plan(): MigrationPlan {
    return migrationPlan(this.snapshot, this.selectionList.selection())
  }

  private showPlan(): void {
    const plan = this.plan()
    this.likedOrderOptions.show(plan)
    this.planSummary.show(plan, this.likedOrderOptions.likedOrder())
    this.skippedList.show(plan)
  }
}
