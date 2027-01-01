import type { FinalReport } from '../engine/final-report.ts'
import type { PageLanguage } from '../i18n/page-language.ts'
import { mainButton, textButton } from './buttons.ts'
import { DownloadButton } from './download-button.ts'
import { warningDialog } from './warning-dialog.ts'

export interface ResultActions {
  readonly reviewRest: (() => void) | null
  retry(): void
  startNewJob(): void
}

function reportDownload(report: FinalReport, pageLanguage: PageLanguage): readonly HTMLElement[] {
  const downloadButton = new DownloadButton('report', pageLanguage, () => Promise.resolve(report))
  return [downloadButton.element, downloadButton.failureLine]
}

function restElements(
  report: FinalReport,
  pageLanguage: PageLanguage,
  reviewRest: () => void,
): readonly HTMLElement[] {
  if (!report.canRetry) {
    return [mainButton('result.rest', pageLanguage, reviewRest)]
  }
  const warning = warningDialog(pageLanguage, {
    name: 'retryWarning',
    extraElements: reportDownload(report, pageLanguage),
    confirm: reviewRest,
  })
  const restButton = textButton('result.rest', pageLanguage, () => {
    warning.showModal()
  })
  return [restButton, warning]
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
  { reviewRest, retry, startNewJob }: ResultActions,
): HTMLElement {
  const actionArea = document.createElement('div')
  actionArea.className = 'actions'
  actionArea.append(
    ...(report.canRetry ? [mainButton('result.retry', pageLanguage, retry)] : []),
    ...(reviewRest === null ? [] : restElements(report, pageLanguage, reviewRest)),
    ...reportDownload(report, pageLanguage),
    ...newJobElements(pageLanguage, startNewJob),
  )
  return actionArea
}
