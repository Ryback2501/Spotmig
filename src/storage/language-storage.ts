import { isLanguage, type Language } from '../i18n/language.ts'

const LANGUAGE_KEY = 'spotmig:language'

function rethrowUnlessRefused(error: unknown): void {
  if (!(error instanceof DOMException)) {
    throw error
  }
}

export class LanguageStorage {
  private readonly openStorage: () => Storage | null

  constructor(openStorage: () => Storage | null) {
    this.openStorage = openStorage
  }

  language(): Language | null {
    try {
      const text = this.openStorage()?.getItem(LANGUAGE_KEY)
      return isLanguage(text) ? text : null
    } catch (error) {
      rethrowUnlessRefused(error)
      return null
    }
  }

  saveLanguage(language: Language): void {
    try {
      this.openStorage()?.setItem(LANGUAGE_KEY, language)
    } catch (error) {
      rethrowUnlessRefused(error)
    }
  }
}
