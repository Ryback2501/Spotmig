import type { JobStep, StepContainer } from '../engine/job-step.ts'
import type { PageLanguage } from '../i18n/page-language.ts'
import { rowTexts, spotifyName } from './row-contents.ts'
import { stepName } from './step-name.ts'

type ShownState = 'processed' | 'running' | 'waiting' | 'skipped'

function shownState({ container, isProcessed }: JobStep, isRunning: boolean): ShownState {
  if (container.kind === 'skipped-playlist') {
    return 'skipped'
  }
  if (isProcessed) {
    return 'processed'
  }
  return isRunning ? 'running' : 'waiting'
}

export class JobStepRow {
  readonly element = document.createElement('li')
  private readonly container: StepContainer
  private readonly pageLanguage: PageLanguage
  private readonly title = spotifyName('')
  private readonly detail = document.createElement('div')
  private state: ShownState = 'waiting'

  constructor(container: StepContainer, pageLanguage: PageLanguage) {
    this.container = container
    this.pageLanguage = pageLanguage
    const mark = document.createElement('div')
    mark.className = 'step-mark'
    this.element.append(mark, rowTexts(this.title, this.detail))
    pageLanguage.follow(() => {
      this.refresh()
    })
  }

  show(step: JobStep, isRunning: boolean): void {
    const state = shownState(step, isRunning)
    if (state !== this.state) {
      this.state = state
      this.refresh()
    }
  }

  private refresh(): void {
    this.element.className = `row job-step-row is-${this.state}`
    this.element.ariaCurrent = this.state === 'running' ? 'true' : null
    this.title.textContent = stepName(this.container, this.pageLanguage)
    this.detail.textContent = this.pageLanguage.text(`jobStep.${this.state}`)
  }
}
