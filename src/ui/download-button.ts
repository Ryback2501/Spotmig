import { type FileContent, jsonFileName, jsonFileText } from '../engine/json-file.ts'
import type { PageLanguage } from '../i18n/page-language.ts'
import { textButton } from './buttons.ts'
import { downloadJson } from './file-download.ts'
import { liveRegion, showLiveText } from './live-text.ts'

export class DownloadButton {
  readonly element: HTMLButtonElement
  readonly failureLine = liveRegion('download-failure is-error')
  private readonly fileContent: FileContent
  private readonly pageLanguage: PageLanguage
  private readonly readContent: () => Promise<unknown>
  private failure: string | null = null

  constructor(
    fileContent: FileContent,
    pageLanguage: PageLanguage,
    readContent: () => Promise<unknown>,
  ) {
    this.fileContent = fileContent
    this.pageLanguage = pageLanguage
    this.readContent = readContent
    this.element = textButton(`${fileContent}.download`, pageLanguage, () => {
      this.showFailure(null)
      this.download().catch((error: unknown) => {
        this.showFailure(String(error))
      })
    })
    pageLanguage.follow(() => {
      this.refreshFailure()
    })
  }

  private async download(): Promise<void> {
    const text = jsonFileText(await this.readContent())
    downloadJson(jsonFileName(this.fileContent, new Date()), text)
  }

  private showFailure(failure: string | null): void {
    this.failure = failure
    this.refreshFailure()
  }

  private refreshFailure(): void {
    const failureText =
      this.failure === null
        ? ''
        : this.pageLanguage.text(`${this.fileContent}.downloadFailed`, { message: this.failure })
    showLiveText(this.failureLine, failureText)
  }
}
