import { migrationPlan } from '../engine/migration-plan.ts'
import type { SourceSnapshot } from '../engine/source-snapshot.ts'
import type { PageLanguage } from '../i18n/page-language.ts'
import { ChoiceList } from './choice-list.ts'
import { LikedOrderChoice } from './liked-order-choice.ts'
import { PlanSummary } from './plan-summary.ts'
import { playlistSuggestion } from './playlist-suggestion.ts'
import { screenPanel } from './screen-panel.ts'
import { SkippedList } from './skipped-list.ts'

export class ReviewScreen {
  readonly element: HTMLElement
  private readonly snapshot: SourceSnapshot
  private readonly pageLanguage: PageLanguage
  private readonly choiceList: ChoiceList
  private readonly likedOrderChoice: LikedOrderChoice
  private readonly planSummary: PlanSummary
  private readonly skippedList: SkippedList

  constructor(snapshot: SourceSnapshot, pageLanguage: PageLanguage, startMigration: () => void) {
    this.snapshot = snapshot
    this.pageLanguage = pageLanguage
    const showPlan = (): void => {
      this.showPlan()
    }
    this.choiceList = new ChoiceList(snapshot, pageLanguage, showPlan)
    this.likedOrderChoice = new LikedOrderChoice(pageLanguage, showPlan)
    this.planSummary = new PlanSummary(pageLanguage, startMigration)
    this.skippedList = new SkippedList(pageLanguage)
    this.element = screenPanel('review.heading', pageLanguage)
    this.element.append(
      ...this.suggestions(),
      this.choiceList.element,
      this.likedOrderChoice.element,
      this.planSummary.element,
      this.skippedList.element,
    )
    pageLanguage.follow(() => {
      this.choiceList.showDetails()
      this.showPlan()
    })
  }

  private suggestions(): readonly HTMLElement[] {
    const { suggestedPlaylist } = migrationPlan(this.snapshot, this.choiceList.selection())
    if (suggestedPlaylist === null) {
      return []
    }
    const chooseSuggestion = (): void => {
      this.choiceList.chooseOnly(suggestedPlaylist.playlist.id)
      this.showPlan()
    }
    return [playlistSuggestion(suggestedPlaylist, this.pageLanguage, chooseSuggestion)]
  }

  private showPlan(): void {
    const plan = migrationPlan(this.snapshot, this.choiceList.selection())
    this.likedOrderChoice.show(plan)
    this.planSummary.show(plan, this.likedOrderChoice.likedOrder())
    this.skippedList.show(plan)
  }
}
