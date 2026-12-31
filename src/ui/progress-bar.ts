import type { TextKey } from '../i18n/dictionary.ts'
import type { PageLanguage } from '../i18n/page-language.ts'
import { percentageOf } from '../engine/progress-figures.ts'

export class ProgressBar {
  readonly element = document.createElement('div')
  private readonly pageLanguage: PageLanguage
  private readonly countText = document.createElement('span')
  private readonly percentageText = document.createElement('span')
  private readonly track = document.createElement('div')
  private readonly fill = document.createElement('div')
  private doneCount = 0
  private totalCount: number | null = null

  constructor(labelKey: TextKey, pageLanguage: PageLanguage) {
    this.pageLanguage = pageLanguage
    const figures = document.createElement('div')
    figures.className = 'progress-figures'
    figures.append(this.countText, this.percentageText)
    this.track.className = 'progress-track'
    this.track.role = 'progressbar'
    this.fill.className = 'progress-fill'
    this.track.append(this.fill)
    this.element.append(figures, this.track)
    pageLanguage.follow(() => {
      this.track.ariaLabel = pageLanguage.text(labelKey)
      this.refresh()
    })
  }

  show(doneCount: number, totalCount: number | null): void {
    this.doneCount = doneCount
    this.totalCount = totalCount
    this.refresh()
  }

  private refresh(): void {
    const { pageLanguage, doneCount, totalCount } = this
    const percentage = totalCount === null ? 0 : percentageOf(doneCount, totalCount)
    const counts = [doneCount, ...(totalCount === null ? [] : [totalCount])]
    this.countText.textContent = counts.map((count) => pageLanguage.numberText(count)).join(' / ')
    this.percentageText.textContent = pageLanguage.percentageText(percentage)
    this.fill.style.width = `${percentage}%`
    this.track.ariaValueNow = String(percentage)
    this.track.ariaValueText = this.countText.textContent
  }
}
