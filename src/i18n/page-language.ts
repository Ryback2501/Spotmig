import type { LanguageStorage } from '../storage/language-storage.ts'
import type { Dictionary, TextKey } from './dictionary.ts'
import { ENGLISH } from './english.ts'
import type { Language } from './language.ts'
import { SPANISH } from './spanish.ts'

const DICTIONARY_BY_LANGUAGE: Readonly<Record<Language, Dictionary>> = { es: SPANISH, en: ENGLISH }

type LanguageFollower = () => void

export class PageLanguage {
  private currentLanguage: Language
  private readonly languageStorage: LanguageStorage
  private readonly followers: LanguageFollower[] = []

  constructor(firstLanguage: Language, languageStorage: LanguageStorage) {
    this.currentLanguage = firstLanguage
    this.languageStorage = languageStorage
  }

  language(): Language {
    return this.currentLanguage
  }

  text(key: TextKey, values: Readonly<Record<string, string>> = {}): string {
    return DICTIONARY_BY_LANGUAGE[this.currentLanguage][key].replaceAll(
      /\{(\w+)\}/g,
      (placeholder, name: string) => values[name] ?? placeholder,
    )
  }

  numberText(number: number): string {
    return new Intl.NumberFormat(this.currentLanguage, { useGrouping: 'always' }).format(number)
  }

  percentageText(percentage: number): string {
    return new Intl.NumberFormat(this.currentLanguage, { style: 'percent' }).format(
      percentage / 100,
    )
  }

  follow(follower: LanguageFollower): void {
    this.followers.push(follower)
    follower()
  }

  choose(language: Language): void {
    this.currentLanguage = language
    this.languageStorage.saveLanguage(language)
    for (const follower of this.followers) {
      follower()
    }
  }
}
