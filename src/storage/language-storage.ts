import { isLanguage, type Language } from '../i18n/language.ts'
import { LocalTextStorage } from './local-text-storage.ts'

export class LanguageStorage {
  private readonly localTextStorage: LocalTextStorage

  constructor(openStorage: () => Storage | null) {
    this.localTextStorage = new LocalTextStorage('spotmig:language', openStorage)
  }

  language(): Language | null {
    const text = this.localTextStorage.text()
    return isLanguage(text) ? text : null
  }

  saveLanguage(language: Language): void {
    this.localTextStorage.save(language)
  }
}
