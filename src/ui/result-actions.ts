import type { FinalReport } from '../engine/final-report.ts'
import type { PageLanguage } from '../i18n/page-language.ts'
import { mainButton } from './buttons.ts'
import { DownloadButton } from './download-button.ts'
import { buttonWithWarning } from './warning-dialog.ts'

export interface ResultActions {
  readonly reviewUnprocessed: (() => void) | null
  retry(): void
  startNewJob(): void
}

function reportDownload(report: FinalReport, pageLanguage: PageLanguage): readonly HTMLElement[] {
  const downloadButton = new DownloadButton('report', pageLanguage, () => Promise.resolve(report))
  return [downloadButton.element, downloadButton.failureLine]
}

function unprocessedElements(
  report: FinalReport,
  pageLanguage: PageLanguage,
  reviewUnprocessed: () => void,
): readonly HTMLElement[] {
  if (!report.canRetry) {
    return [mainButton('result.rest', pageLanguage, reviewUnprocessed)]
  }
  return buttonWithWarning('result.rest', pageLanguage, {
    name: 'retryWarning',
    extraElements: reportDownload(report, pageLanguage),
    confirm: reviewUnprocessed,
  })
}

export function resultActionArea(
  report: FinalReport,
  pageLanguage: PageLanguage,
  { reviewUnprocessed, retry, startNewJob }: ResultActions,
): HTMLElement {
  const actionArea = document.createElement('div')
  actionArea.className = 'actions'
  actionArea.append(
    ...(report.canRetry ? [mainButton('result.retry', pageLanguage, retry)] : []),
    ...(reviewUnprocessed === null
      ? []
      : unprocessedElements(report, pageLanguage, reviewUnprocessed)),
    ...reportDownload(report, pageLanguage),
    ...buttonWithWarning('result.newJob', pageLanguage, {
      name: 'newJobWarning',
      extraElements: [],
      confirm: startNewJob,
    }),
  )
  return actionArea
}
