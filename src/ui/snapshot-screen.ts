import { percentageOf } from '../engine/progress-figures.ts'
import type { SnapshotPart, SnapshotUpdate } from '../engine/progress-update.ts'
import type { PageLanguage } from '../i18n/page-language.ts'
import { mainButton, textButton } from './buttons.ts'
import { showLiveText } from './live-text.ts'
import { ProgressBar } from './progress-bar.ts'
import { rowList } from './row-contents.ts'
import { screenPanel } from './screen-panel.ts'
import { snapshotRow } from './snapshot-row.ts'

interface SnapshotActions {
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
  private readonly statusLine = document.createElement('p')
  private readonly actions = document.createElement('div')
  private readonly rowList = rowList([])
  private readonly shownPartKeys = new Set<string>()
  private readCount = 0
  private totalCount: number | null = null
  private isFinished = false
  private downloadFailure: string | null = null

  constructor(pageLanguage: PageLanguage, { openReview, download }: SnapshotActions) {
    this.pageLanguage = pageLanguage
    this.progressBar = new ProgressBar(pageLanguage)
    this.statusLine.role = 'status'
    this.actions.className = 'actions'
    this.actions.hidden = true
    this.actions.append(
      mainButton('snapshot.review', pageLanguage, openReview),
      textButton('snapshot.download', pageLanguage, () => {
        this.showDownload(download())
      }),
    )
    this.element = screenPanel('snapshot.heading', pageLanguage)
    this.element.append(this.statusLine, this.progressBar.element, this.actions, this.rowList)
    pageLanguage.follow(() => {
      this.rowList.ariaLabel = pageLanguage.text('snapshot.list.label')
      this.showProgress()
      this.showStatus()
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
    this.isFinished = state.state === 'finished'
    this.actions.hidden = !this.isFinished
    this.showStatus()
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
    this.statusLine.classList.toggle('is-error', downloadFailure !== null)
    this.showStatus()
  }

  private statusText(): string {
    if (this.downloadFailure !== null) {
      return this.pageLanguage.text('snapshot.downloadFailed', { message: this.downloadFailure })
    }
    return this.pageLanguage.text(this.isFinished ? 'snapshot.finished' : 'snapshot.reading')
  }

  private showStatus(): void {
    showLiveText(this.statusLine, this.statusText())
  }
}
