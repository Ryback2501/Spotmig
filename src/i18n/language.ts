export const LANGUAGES = ['es', 'en'] as const

export type Language = (typeof LANGUAGES)[number]

export function isLanguage(value: unknown): value is Language {
  return LANGUAGES.some((language) => language === value)
}

export function preferredLanguage(browserLanguages: readonly string[]): Language {
  const [preferredTag = ''] = browserLanguages
  const [languageCode = ''] = preferredTag.toLowerCase().split('-')
  return languageCode === 'es' ? 'es' : 'en'
}
