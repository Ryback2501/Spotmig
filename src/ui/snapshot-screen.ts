import type { SnapshotPart, SnapshotUpdate } from '../engine/progress-update.ts'
import type { PageLanguage } from '../i18n/page-language.ts'
import { mainButton, textButton } from './buttons.ts'
import { ProgressBar } from './progress-bar.ts'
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
  private readonly rowList = document.createElement('ul')
  private readonly shownPartKeys = new Set<string>()
  private isFinished = false
  private downloadFailure: string | null = null

  constructor(pageLanguage: PageLanguage, { openReview, download }: SnapshotActions) {
    this.pageLanguage = pageLanguage
    this.progressBar = new ProgressBar('snapshot.progress.label', pageLanguage)
    this.statusLine.role = 'status'
    this.actions.className = 'actions'
    this.actions.hidden = true
    this.actions.append(
      mainButton('snapshot.review', pageLanguage, openReview),
      textButton('snapshot.download', pageLanguage, () => {
        this.showDownload(download())
      }),
    )
    this.rowList.className = 'row-list'
    this.rowList.role = 'list'
    this.element = screenPanel('snapshot.heading', pageLanguage)
    this.element.append(this.statusLine, this.progressBar.element, this.actions, this.rowList)
    pageLanguage.follow(() => {
      this.rowList.ariaLabel = pageLanguage.text('snapshot.list.label')
      this.showStatus()
    })
  }

  showUpdate({ state, readParts, totalCount }: SnapshotUpdate): void {
    this.progressBar.show(readParts.length, totalCount)
    for (const part of readParts.filter((readPart) => !this.shownPartKeys.has(partKey(readPart)))) {
      this.shownPartKeys.add(partKey(part))
      this.rowList.append(snapshotRow(part, this.pageLanguage))
    }
    this.isFinished = state.state === 'finished'
    this.actions.hidden = !this.isFinished
    this.showStatus()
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
    const statusText = this.statusText()
    if (this.statusLine.textContent !== statusText) {
      this.statusLine.textContent = statusText
    }
  }
}
