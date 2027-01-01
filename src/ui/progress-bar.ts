import type { PageLanguage } from '../i18n/page-language.ts'

interface ShownProgress {
  readonly name: string
  readonly counts: string
  readonly percentage: number
}

export class ProgressBar {
  readonly element = document.createElement('div')
  private readonly pageLanguage: PageLanguage
  private readonly countText = document.createElement('span')
  private readonly percentageText = document.createElement('span')
  private readonly track = document.createElement('div')
  private readonly fill = document.createElement('div')

  constructor(pageLanguage: PageLanguage) {
    this.pageLanguage = pageLanguage
    const figures = document.createElement('div')
    figures.className = 'progress-figures'
    this.percentageText.className = 'progress-percentage'
    figures.append(this.countText, this.percentageText)
    this.track.className = 'progress-track'
    this.track.role = 'progressbar'
    this.track.ariaValueMin = '0'
    this.track.ariaValueMax = '100'
    this.fill.className = 'progress-fill'
    this.track.append(this.fill)
    this.element.append(figures, this.track)
  }

  show({ name, counts, percentage }: ShownProgress): void {
    this.countText.textContent = counts
    this.percentageText.textContent = this.pageLanguage.percentageText(percentage)
    this.fill.style.width = `${percentage}%`
    this.track.ariaLabel = name
    this.track.ariaValueNow = String(percentage)
    this.track.ariaValueText = counts
  }
}
