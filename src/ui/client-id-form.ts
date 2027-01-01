import type { PageLanguage } from '../i18n/page-language.ts'
import { clientIdCheck } from '../spotify/client-id.ts'
import { localizedElement } from './localized-element.ts'

const FIELD_ID = 'client-id'
const REFUSAL_ID = 'client-id-refusal'
const SIGN_INS_NOTE_ID = 'client-id-sign-ins-note'

export interface SavedClientId {
  readonly clientId: string | null
  readonly hasSignIns: boolean
}

export class ClientIdForm {
  readonly element = document.createElement('form')
  private readonly pageLanguage: PageLanguage
  private readonly acceptClientId: (clientId: string) => void
  private readonly field = document.createElement('input')
  private readonly refusalLine = document.createElement('p')
  private refusal: 'empty' | 'invalid' | null = null

  constructor(
    pageLanguage: PageLanguage,
    { clientId, hasSignIns }: SavedClientId,
    acceptClientId: (clientId: string) => void,
  ) {
    this.pageLanguage = pageLanguage
    this.acceptClientId = acceptClientId
    this.prepareField(clientId ?? '')
    this.refusalLine.id = REFUSAL_ID
    this.refusalLine.className = 'is-error'
    this.refusalLine.role = 'alert'
    const label = localizedElement('label', 'clientId.label', pageLanguage)
    label.htmlFor = FIELD_ID
    const continueButton = localizedElement('button', 'clientId.continue', pageLanguage)
    continueButton.className = 'main-button'
    this.element.className = 'client-id-form'
    this.element.append(label, this.field, this.refusalLine, continueButton)
    if (hasSignIns) {
      this.addSignInsNote()
    }
    this.element.addEventListener('submit', (event) => {
      event.preventDefault()
      this.submit()
    })
    pageLanguage.follow(() => {
      this.showRefusal(this.refusal)
    })
  }

  private prepareField(firstClientId: string): void {
    this.field.id = FIELD_ID
    this.field.value = firstClientId
    this.field.autocomplete = 'off'
    this.field.autocapitalize = 'none'
    this.field.spellcheck = false
    this.field.setAttribute('aria-describedby', REFUSAL_ID)
  }

  private addSignInsNote(): void {
    const note = localizedElement('p', 'clientId.signInsNote', this.pageLanguage)
    note.id = SIGN_INS_NOTE_ID
    this.field.after(note)
    this.field.setAttribute('aria-describedby', `${SIGN_INS_NOTE_ID} ${REFUSAL_ID}`)
  }

  private submit(): void {
    const check = clientIdCheck(this.field.value)
    if (check.status === 'valid') {
      this.showRefusal(null)
      this.field.value = check.clientId
      this.acceptClientId(check.clientId)
    } else {
      this.showRefusal(check.status)
      this.field.focus()
    }
  }

  private showRefusal(refusal: typeof this.refusal): void {
    this.refusal = refusal
    this.field.ariaInvalid = refusal === null ? null : 'true'
    this.refusalLine.textContent =
      refusal === null ? '' : this.pageLanguage.text(`clientId.${refusal}`)
  }
}
