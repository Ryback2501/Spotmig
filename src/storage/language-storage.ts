import { isLanguage, type Language } from '../i18n/language.ts'
import { LocalText } from './local-text.ts'

export class LanguageStorage {
  private readonly storedLanguage: LocalText

  constructor(openStorage: () => Storage | null) {
    this.storedLanguage = new LocalText('spotmig:language', openStorage)
  }

  language(): Language | null {
    const text = this.storedLanguage.text()
    return isLanguage(text) ? text : null
  }

  saveLanguage(language: Language): void {
    this.storedLanguage.save(language)
  }
}
