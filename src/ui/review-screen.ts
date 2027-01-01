import type { JobLibrary } from '../engine/job-library.ts'
import type { LikedOrder } from '../engine/library-migration.ts'
import { type MigrationPlan, migrationPlan } from '../engine/migration-plan.ts'
import type { PageLanguage } from '../i18n/page-language.ts'
import { SelectionList } from './selection-list.ts'
import { LikedOrderOptions } from './liked-order-options.ts'
import { migrationAdvice } from './migration-advice.ts'
import { PlanSummary } from './plan-summary.ts'
import { playlistSuggestion } from './playlist-suggestion.ts'
import { screenPanel } from './screen-panel.ts'
import { SkippedList } from './skipped-list.ts'
import { discardElements } from './warning-dialog.ts'

interface ReviewActions {
  startMigration(plan: MigrationPlan, likedOrder: LikedOrder): void
  discard(): void
}

export class ReviewScreen {
  readonly element: HTMLElement
  private readonly jobLibrary: JobLibrary
  private readonly pageLanguage: PageLanguage
  private readonly selectionList: SelectionList
  private readonly likedOrderOptions: LikedOrderOptions
  private readonly planSummary: PlanSummary
  private readonly skippedList: SkippedList

  constructor(jobLibrary: JobLibrary, pageLanguage: PageLanguage, reviewActions: ReviewActions) {
    this.jobLibrary = jobLibrary
    this.pageLanguage = pageLanguage
    const showPlan = (): void => {
      this.showPlan()
    }
    this.selectionList = new SelectionList(jobLibrary, pageLanguage, showPlan)
    this.likedOrderOptions = new LikedOrderOptions(pageLanguage, showPlan)
    this.planSummary = new PlanSummary(pageLanguage, () => {
      reviewActions.startMigration(this.plan(), this.likedOrderOptions.likedOrder())
    })
    this.skippedList = new SkippedList(pageLanguage)
    const actions = document.createElement('div')
    actions.className = 'actions'
    actions.append(
      ...discardElements(pageLanguage, () => {
        reviewActions.discard()
      }),
    )
    this.element = screenPanel('review.heading', pageLanguage)
    this.element.append(
      ...this.suggestions(),
      this.selectionList.element,
      this.likedOrderOptions.element,
      migrationAdvice(pageLanguage),
      this.planSummary.element,
      this.skippedList.element,
      actions,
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
    return migrationPlan(this.jobLibrary.snapshot, this.selectionList.selection())
  }

  private showPlan(): void {
    const plan = this.plan()
    this.likedOrderOptions.show(plan)
    this.planSummary.show(plan, this.likedOrderOptions.likedOrder())
    this.skippedList.show(plan)
  }
}
