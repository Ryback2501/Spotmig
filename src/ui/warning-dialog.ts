import type { PageLanguage } from '../i18n/page-language.ts'
import { mainButton, textButton } from './buttons.ts'
import { localizedElement } from './localized-element.ts'

interface WarningContents {
  readonly name: 'retryWarning' | 'newJobWarning'
  readonly extraElements: readonly HTMLElement[]
  confirm(): void
}

export function warningDialog(
  pageLanguage: PageLanguage,
  contents: WarningContents,
): HTMLDialogElement {
  const { name, extraElements } = contents
  const dialog = document.createElement('dialog')
  const heading = localizedElement('h3', `${name}.heading`, pageLanguage)
  const explanation = localizedElement('p', `${name}.explanation`, pageLanguage)
  heading.id = `${name}-heading`
  explanation.id = `${name}-explanation`
  dialog.className = 'warning-dialog'
  dialog.setAttribute('aria-labelledby', heading.id)
  dialog.setAttribute('aria-describedby', explanation.id)
  const confirmButton = mainButton(`${name}.confirm`, pageLanguage, () => {
    dialog.close()
    contents.confirm()
  })
  const cancelButton = textButton('warning.cancel', pageLanguage, () => {
    dialog.close()
  })
  cancelButton.autofocus = true
  const actions = document.createElement('div')
  actions.className = 'actions'
  actions.append(confirmButton, cancelButton, ...extraElements)
  dialog.append(heading, explanation, actions)
  return dialog
}
