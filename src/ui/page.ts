import { APP_NAME } from '../app-name.ts'
import type { AppInstallation } from '../browser/app-installation.ts'
import type { AppUpdate } from '../browser/app-update.ts'
import type { NetworkStatus } from '../browser/network-status.ts'
import { StorageError } from '../engine/storage-error.ts'
import type { PageLanguage } from '../i18n/page-language.ts'
import { signInFailure } from '../spotify/sign-in-failure.ts'
import { failureScreen } from './failure-screen.ts'
import { InstallButton } from './install-button.ts'
import { languageSelector } from './language-selector.ts'
import { localizedElement } from './localized-element.ts'
import { offlineNotice } from './offline-notice.ts'
import { persistenceWarningBox } from './persistence-warning-box.ts'
import { type SignInFailureActions, signInFailureScreen } from './sign-in-failure-screen.ts'
import { type PageStep, StepList } from './step-list.ts'
import { UpdateMessage } from './update-message.ts'

export class Page {
  private readonly pageLanguage: PageLanguage
  private readonly appName = document.createElement('div')
  private readonly main = document.createElement('main')
  private readonly stepList: StepList
  private readonly screenArea = document.createElement('div')
  private persistenceWarningBox: HTMLElement | null = null

  constructor(
    pageLanguage: PageLanguage,
    networkStatus: NetworkStatus,
    appInstallation: AppInstallation,
  ) {
    this.pageLanguage = pageLanguage
    this.stepList = new StepList(pageLanguage)
    this.main.append(this.stepList.element, this.screenArea)
    const footer = document.createElement('footer')
    footer.append(localizedElement('p', 'affiliation.notice', pageLanguage))
    const notice = offlineNotice(pageLanguage, networkStatus)
    const installButton = new InstallButton(pageLanguage, appInstallation)
    installButton.element.addEventListener('click', () => {
      this.focusHeading()
    })
    const header = this.header(installButton.element)
    if (appInstallation.isDoneByHand()) {
      header.append(this.installInstructions())
    }
    document.body.append(header, installButton.statusLine, notice, this.main, footer)
    pageLanguage.follow(() => {
      document.title = pageLanguage.text('page.title')
      document.documentElement.lang = pageLanguage.language()
    })
  }

  markAsDemo(): void {
    this.stepList.removeSetupStep()
    const demoLabel = localizedElement('p', 'demo.label', this.pageLanguage)
    demoLabel.className = 'demo-label'
    this.appName.append(demoLabel)
  }

  addUpdateMessage(appUpdate: AppUpdate, reportError: (error: unknown) => void): void {
    const updateMessage = new UpdateMessage(this.pageLanguage, appUpdate, {
      onClose: () => {
        this.focusHeading()
      },
      reportError,
    })
    this.main.before(updateMessage.element)
  }

  showUnlockedTabsWarning(): void {
    const warning = localizedElement('p', 'unlockedTabs.warning', this.pageLanguage)
    warning.className = 'page-warning'
    this.main.prepend(warning)
  }

  showPersistenceWarning(onClose: () => void): void {
    this.removePersistenceWarning()
    this.persistenceWarningBox = persistenceWarningBox(this.pageLanguage, () => {
      this.removePersistenceWarning()
      this.focusHeading()
      onClose()
    })
    this.main.prepend(this.persistenceWarningBox)
  }

  removePersistenceWarning(): void {
    this.persistenceWarningBox?.remove()
    this.persistenceWarningBox = null
  }

  show(pageStep: PageStep, screen: HTMLElement): void {
    this.stepList.mark(pageStep)
    this.replaceScreen(screen)
  }

  reportFailure(work: Promise<void>): void {
    work.catch((error: unknown) => {
      const kind = error instanceof StorageError ? 'storageFailure' : 'failure'
      this.replaceScreen(failureScreen(kind, String(error), this.pageLanguage))
    })
  }

  reportSignInFailure(work: Promise<void>, actions: SignInFailureActions): void {
    const explainFailure = (error: unknown): void => {
      const failure = signInFailure(error)
      if (failure === null) {
        throw error
      }
      this.show('connect', signInFailureScreen(failure, this.pageLanguage, actions))
    }
    this.reportFailure(work.catch(explainFailure))
  }

  private replaceScreen(screen: HTMLElement): void {
    const isFirstScreen = !this.screenArea.hasChildNodes()
    this.screenArea.replaceChildren(screen)
    if (!isFirstScreen) {
      this.focusHeading()
    }
  }

  private focusHeading(): void {
    const heading = this.screenArea.querySelector('h2')
    if (heading !== null) {
      heading.tabIndex = -1
      heading.focus()
    }
  }

  private installInstructions(): HTMLElement {
    const instructions = localizedElement('p', 'install.instructions', this.pageLanguage)
    instructions.className = 'install-instructions'
    return instructions
  }

  private header(installButton: HTMLElement): HTMLElement {
    const header = document.createElement('header')
    const heading = document.createElement('h1')
    heading.textContent = APP_NAME
    this.appName.className = 'app-name'
    this.appName.append(heading)
    header.append(this.appName, installButton, languageSelector(this.pageLanguage))
    return header
  }
}
