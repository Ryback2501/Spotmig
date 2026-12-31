import { preferredLanguage } from './i18n/language.ts'
import { PageLanguage } from './i18n/page-language.ts'
import { LanguageStorage } from './storage/language-storage.ts'
import { showPage } from './ui/page.ts'

const languageStorage = new LanguageStorage(() => localStorage)
const firstLanguage = languageStorage.language() ?? preferredLanguage(navigator.languages)
showPage(new PageLanguage(firstLanguage, languageStorage))
