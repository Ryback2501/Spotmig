import type { FinalReport } from '../engine/final-report.ts'
import type { PageLanguage } from '../i18n/page-language.ts'
import { mainButton, textButton } from './buttons.ts'
import { DownloadButton } from './download-button.ts'
import { warningDialog } from './warning-dialog.ts'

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
  const warning = warningDialog(pageLanguage, {
    name: 'retryWarning',
    extraElements: reportDownload(report, pageLanguage),
    confirm: reviewUnprocessed,
  })
  const unprocessedButton = textButton('result.rest', pageLanguage, () => {
    warning.showModal()
  })
  return [unprocessedButton, warning]
}

function newJobElements(
  pageLanguage: PageLanguage,
  startNewJob: () => void,
): readonly HTMLElement[] {
  const warning = warningDialog(pageLanguage, {
    name: 'newJobWarning',
    extraElements: [],
    confirm: startNewJob,
  })
  const newJobButton = textButton('result.newJob', pageLanguage, () => {
    warning.showModal()
  })
  return [newJobButton, warning]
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
    ...newJobElements(pageLanguage, startNewJob),
  )
  return actionArea
}
