import { isPause } from '../engine/job-state.ts'
import { type JobStep, runningStep } from '../engine/job-step.ts'
import { percentage } from '../engine/progress-figures.ts'
import type { MigrationUpdate } from '../engine/progress-update.ts'
import type { SignInNotice } from '../engine/stopped-job.ts'
import type { PageLanguage } from '../i18n/page-language.ts'
import { FiguresBar } from './figures-bar.ts'
import { JobStateArea } from './job-state-area.ts'
import { JobStepList } from './job-step-list.ts'
import { liveRegion, showLiveText } from './live-text.ts'
import { localizedElement } from './localized-element.ts'
import type { DiscardableJobActions } from './job-button.ts'
import { screenPanel } from './screen-panel.ts'
import { nextShownStep } from './shown-step.ts'
import { stepName } from './step-name.ts'

const ANNOUNCEMENT_PERCENTAGE_INTERVAL = 10

export class MigrationScreen {
  readonly element: HTMLElement
  private readonly pageLanguage: PageLanguage
  private readonly jobStateArea: JobStateArea
  private readonly announcement = liveRegion('migration-announcement')
  private readonly keepOpenNote: HTMLElement
  private readonly bars = document.createElement('div')
  private readonly jobBar: FiguresBar
  private readonly stepBar: FiguresBar
  private readonly jobStepList: JobStepList
  private latestUpdate: MigrationUpdate | null = null
  private shownStep: JobStep | null = null
  private announcedPercentage = 0

  constructor(pageLanguage: PageLanguage, jobActions: DiscardableJobActions) {
    this.pageLanguage = pageLanguage
    this.jobStateArea = new JobStateArea(
      pageLanguage,
      { running: 'migration.running', finished: 'migration.finished' },
      jobActions,
    )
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
    this.shownStep = nextShownStep(update, this.shownStep)
    this.jobStateArea.show(update.state)
    this.jobStepList.show(update.steps, isPause(update.state) ? null : runningStep(update.steps))
    this.keepOpenNote.hidden = update.state.state === 'finished'
    this.refresh()
  }

  explain(notices: readonly SignInNotice[]): void {
    this.jobStateArea.explain(notices)
  }

  private body(): HTMLElement {
    const progressArea = document.createElement('div')
    progressArea.className = 'job-progress'
    progressArea.append(this.jobStateArea.element, this.announcement, this.bars)
    const body = document.createElement('div')
    body.className = 'job-body migration-body'
    body.append(progressArea, this.jobStepList.element)
    return body
  }

  private refresh(): void {
    if (this.latestUpdate !== null) {
      this.showFigures(this.latestUpdate)
    }
  }

  private showFigures({ jobFigures }: MigrationUpdate): void {
    this.bars.hidden = false
    this.jobBar.show(this.pageLanguage.text('migration.whole'), jobFigures)
    this.stepBar.element.hidden = this.shownStep === null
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
