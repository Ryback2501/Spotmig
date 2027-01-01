import { type JobStep, runningStep } from '../engine/job-step.ts'
import { percentage } from '../engine/progress-figures.ts'
import type { MigrationUpdate } from '../engine/progress-update.ts'
import type { PageLanguage } from '../i18n/page-language.ts'
import { FiguresBar } from './figures-bar.ts'
import { JobStepList } from './job-step-list.ts'
import { showLiveText } from './live-text.ts'
import { localizedElement } from './localized-element.ts'
import { screenPanel } from './screen-panel.ts'
import { stepName } from './step-name.ts'

const ANNOUNCEMENT_PERCENTAGE_INTERVAL = 10

function liveRegion(className: string): HTMLElement {
  const region = document.createElement('p')
  region.className = className
  region.role = 'status'
  return region
}

export class MigrationScreen {
  readonly element: HTMLElement
  private readonly pageLanguage: PageLanguage
  private readonly stateLine = liveRegion('migration-state')
  private readonly announcement = liveRegion('migration-announcement')
  private readonly keepOpenNote: HTMLElement
  private readonly bars = document.createElement('div')
  private readonly jobBar: FiguresBar
  private readonly stepBar: FiguresBar
  private readonly jobStepList: JobStepList
  private latestUpdate: MigrationUpdate | null = null
  private shownStep: JobStep | null = null
  private announcedPercentage = 0

  constructor(pageLanguage: PageLanguage) {
    this.pageLanguage = pageLanguage
    this.keepOpenNote = localizedElement('p', 'migration.keepOpen', pageLanguage)
    this.jobBar = new FiguresBar(pageLanguage)
    this.stepBar = new FiguresBar(pageLanguage)
    this.jobStepList = new JobStepList(pageLanguage)
    this.bars.className = 'migration-bars'
    this.bars.hidden = true
    this.bars.append(this.jobBar.element, this.stepBar.element)
    this.element = screenPanel('migration.heading', pageLanguage)
    this.element.append(this.keepOpenNote, this.body())
    pageLanguage.follow(() => {
      this.refresh()
    })
  }

  showUpdate(update: MigrationUpdate): void {
    this.latestUpdate = update
    this.shownStep = update.step ?? this.shownStep ?? runningStep(update.steps)
    this.jobStepList.show(update.steps)
    this.refresh()
  }

  private body(): HTMLElement {
    const progressArea = document.createElement('div')
    progressArea.className = 'migration-progress'
    progressArea.append(this.stateLine, this.announcement, this.bars)
    const body = document.createElement('div')
    body.className = 'migration-body'
    body.append(progressArea, this.jobStepList.element)
    return body
  }

  private refresh(): void {
    const isFinished = this.latestUpdate?.state.state === 'finished'
    showLiveText(
      this.stateLine,
      this.pageLanguage.text(isFinished ? 'migration.finished' : 'migration.running'),
    )
    this.keepOpenNote.hidden = isFinished
    if (this.latestUpdate !== null) {
      this.showFigures(this.latestUpdate)
    }
  }

  private showFigures({ jobFigures }: MigrationUpdate): void {
    this.bars.hidden = false
    this.jobBar.show(this.pageLanguage.text('migration.whole'), jobFigures)
    if (this.shownStep !== null) {
      const { container, figures } = this.shownStep
      this.stepBar.show(stepName(container, this.pageLanguage), figures)
    }
    this.announce(percentage(jobFigures))
  }

  private announce(jobPercentage: number): void {
    if (
      jobPercentage - (jobPercentage % ANNOUNCEMENT_PERCENTAGE_INTERVAL) >
      this.announcedPercentage
    ) {
      this.announcedPercentage = jobPercentage
    }
    if (this.announcedPercentage > 0) {
      const percentageText = this.pageLanguage.percentageText(this.announcedPercentage)
      showLiveText(
        this.announcement,
        this.pageLanguage.text('migration.announcement', { percentage: percentageText }),
      )
    }
  }
}
