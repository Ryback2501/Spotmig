import type { AppInstallation } from '../browser/app-installation.ts'
import type { PageLanguage } from '../i18n/page-language.ts'
import { textButton } from './buttons.ts'

export function installButton(
  pageLanguage: PageLanguage,
  appInstallation: AppInstallation,
  install: () => void,
): HTMLButtonElement {
  const button = textButton('install.button', pageLanguage, install)
  const refresh = (): void => {
    button.hidden = !appInstallation.isOffered()
  }
  appInstallation.onChange(refresh)
  refresh()
  return button
}
