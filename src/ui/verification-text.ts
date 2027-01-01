import type { ReportedVerification, UnmigratedItem } from '../engine/final-report.ts'
import type { PageLanguage } from '../i18n/page-language.ts'

export function verificationText(
  { matchCount, regionalCount }: ReportedVerification,
  unmigratedItems: readonly UnmigratedItem[],
  pageLanguage: PageLanguage,
): string {
  const differingCount = unmigratedItems.filter(
    ({ reason }) => reason === 'differs-in-destination',
  ).length
  if (regionalCount + differingCount === 0) {
    return pageLanguage.text('verification.complete')
  }
  const counts = [
    pageLanguage.countText('count.matching', matchCount),
    ...(regionalCount > 0 ? [pageLanguage.countText('count.regional', regionalCount)] : []),
    ...(differingCount > 0 ? [pageLanguage.countText('count.differing', differingCount)] : []),
  ]
  return pageLanguage.text('verification.counts', { counts: counts.join(', ') })
}
