import { percentageOf } from '../engine/progress-figures.ts'
import type { SnapshotPart, SnapshotUpdate } from '../engine/progress-update.ts'
import type { SourceSnapshot } from '../engine/source-snapshot.ts'
import type { SignInNotice } from '../engine/stopped-job.ts'
import type { PageLanguage } from '../i18n/page-language.ts'
import { mainButton } from './buttons.ts'
import { DownloadButton } from './download-button.ts'
import { JobStateArea } from './job-state-area.ts'
import type { DiscardableJobActions } from './job-button.ts'
import { ProgressBar } from './progress-bar.ts'
import { rowList } from './row-contents.ts'
import { screenPanel } from './screen-panel.ts'
import { snapshotRow } from './snapshot-row.ts'

interface SnapshotActions extends DiscardableJobActions {
  openReview(): void
  snapshot(): Promise<SourceSnapshot>
}

function partKey(part: SnapshotPart): string {
  return part.kind === 'playlist' ? `playlist:${part.playlist.id}` : `category:${part.name}`
}

export class SnapshotScreen {
  readonly element: HTMLElement
  private readonly pageLanguage: PageLanguage
  private readonly progressBar: ProgressBar
  private readonly jobStateArea: JobStateArea
  private readonly actions = document.createElement('div')
  private readonly rowList = rowList([])
  private readonly shownPartKeys = new Set<string>()
  private readCount = 0
  private totalCount: number | null = null

  constructor(pageLanguage: PageLanguage, snapshotActions: SnapshotActions) {
    this.pageLanguage = pageLanguage
    this.jobStateArea = new JobStateArea(
      pageLanguage,
      { running: 'snapshot.reading', finished: 'snapshot.finished' },
      snapshotActions,
    )
    this.progressBar = new ProgressBar(pageLanguage)
    const downloadButton = new DownloadButton('snapshot', pageLanguage, () =>
      snapshotActions.snapshot(),
    )
    this.actions.className = 'actions'
    this.actions.hidden = true
    this.actions.append(
      mainButton('snapshot.review', pageLanguage, () => {
        snapshotActions.openReview()
      }),
      downloadButton.element,
      downloadButton.failureLine,
    )
    this.element = screenPanel('snapshot.heading', pageLanguage)
    this.element.append(this.body())
    pageLanguage.follow(() => {
      this.rowList.ariaLabel = pageLanguage.text('snapshot.list.label')
      this.showProgress()
    })
  }

  showUpdate({ state, readParts, totalCount }: SnapshotUpdate): void {
    this.readCount = readParts.length
    this.totalCount = totalCount
    this.showProgress()
    for (const part of readParts.filter((readPart) => !this.shownPartKeys.has(partKey(readPart)))) {
      this.shownPartKeys.add(partKey(part))
      this.rowList.append(snapshotRow(part, this.pageLanguage))
    }
    this.actions.hidden = state.state !== 'finished'
    this.jobStateArea.show(state)
  }

  explain(notices: readonly SignInNotice[]): void {
    this.jobStateArea.explain(notices)
  }

  private body(): HTMLElement {
    const progressArea = document.createElement('div')
    progressArea.className = 'job-progress'
    progressArea.append(this.jobStateArea.element, this.progressBar.element)
    const body = document.createElement('div')
    body.className = 'job-body'
    body.append(progressArea, this.actions, this.rowList)
    return body
  }

  private showProgress(): void {
    const { pageLanguage, readCount, totalCount } = this
    const counts = [readCount, ...(totalCount === null ? [] : [totalCount])]
    this.progressBar.show({
      name: pageLanguage.text('snapshot.progress.label'),
      counts: counts.map((count) => pageLanguage.numberText(count)).join(' / '),
      percentage: totalCount === null ? 0 : percentageOf(readCount, totalCount),
    })
  }
}
