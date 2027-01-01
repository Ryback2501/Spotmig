import type { PageLanguage } from '../i18n/page-language.ts'
import type { Role } from '../spotify/spotify-request.ts'

const ACCOUNT_KEY_BY_ROLE = {
  SOURCE: 'account.source',
  DESTINATION: 'account.destination',
} as const

export function accountText(role: Role, pageLanguage: PageLanguage): string {
  return pageLanguage.text(ACCOUNT_KEY_BY_ROLE[role])
}
