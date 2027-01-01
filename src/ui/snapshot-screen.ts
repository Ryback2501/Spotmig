import { percentageOf } from '../engine/progress-figures.ts'
import type { SnapshotPart, SnapshotUpdate } from '../engine/progress-update.ts'
import type { PageLanguage } from '../i18n/page-language.ts'
import { mainButton, textButton } from './buttons.ts'
import { JobStateArea } from './job-state-area.ts'
import { liveRegion, showLiveText } from './live-text.ts'
import type { JobActions } from './pause-button.ts'
import { ProgressBar } from './progress-bar.ts'
import { rowList } from './row-contents.ts'
import { screenPanel } from './screen-panel.ts'
import { snapshotRow } from './snapshot-row.ts'

interface SnapshotActions extends JobActions {
  openReview(): void
  download(): Promise<void>
}

function partKey(part: SnapshotPart): string {
  return part.kind === 'playlist' ? `playlist:${part.playlist.id}` : `category:${part.name}`
}

export class SnapshotScreen {
  readonly element: HTMLElement
  private readonly pageLanguage: PageLanguage
  private readonly progressBar: ProgressBar
  private readonly jobStateArea: JobStateArea
  private readonly downloadFailureLine = liveRegion('download-failure is-error')
  private readonly actions = document.createElement('div')
  private readonly rowList = rowList([])
  private readonly shownPartKeys = new Set<string>()
  private readCount = 0
  private totalCount: number | null = null
  private downloadFailure: string | null = null

  constructor(pageLanguage: PageLanguage, snapshotActions: SnapshotActions) {
    this.pageLanguage = pageLanguage
    this.jobStateArea = new JobStateArea(
      pageLanguage,
      { running: 'snapshot.reading', finished: 'snapshot.finished' },
      snapshotActions,
    )
    this.progressBar = new ProgressBar(pageLanguage)
    this.actions.className = 'actions'
    this.actions.hidden = true
    this.actions.append(
      mainButton('snapshot.review', pageLanguage, () => {
        snapshotActions.openReview()
      }),
      textButton('snapshot.download', pageLanguage, () => {
        this.showDownload(snapshotActions.download())
      }),
      this.downloadFailureLine,
    )
    this.element = screenPanel('snapshot.heading', pageLanguage)
    this.element.append(this.body())
    pageLanguage.follow(() => {
      this.rowList.ariaLabel = pageLanguage.text('snapshot.list.label')
      this.showProgress()
      this.refreshDownloadFailure()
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

  private showDownload(download: Promise<void>): void {
    this.showDownloadFailure(null)
    download.catch((error: unknown) => {
      this.showDownloadFailure(String(error))
    })
  }

  private showDownloadFailure(downloadFailure: string | null): void {
    this.downloadFailure = downloadFailure
    this.refreshDownloadFailure()
  }

  private refreshDownloadFailure(): void {
    const failureText =
      this.downloadFailure === null
        ? ''
        : this.pageLanguage.text('snapshot.downloadFailed', { message: this.downloadFailure })
    showLiveText(this.downloadFailureLine, failureText)
  }
}
