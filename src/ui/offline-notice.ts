import type { NetworkStatus } from '../browser/network-status.ts'
import type { PageLanguage } from '../i18n/page-language.ts'
import { liveRegion, showLiveText } from './live-text.ts'

export function offlineNotice(
  pageLanguage: PageLanguage,
  networkStatus: NetworkStatus,
): HTMLElement {
  const notice = liveRegion('page-warning')
  const refresh = (): void => {
    showLiveText(notice, networkStatus.isOffline() ? pageLanguage.text('offline.notice') : '')
  }
  networkStatus.onChange(refresh)
  pageLanguage.follow(refresh)
  return notice
}
