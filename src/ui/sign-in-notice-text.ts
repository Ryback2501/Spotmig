import type { SignInNotice } from '../engine/stopped-job.ts'
import type { PageLanguage } from '../i18n/page-language.ts'
import { accountText } from './account-text.ts'

export function signInNoticeText(notice: SignInNotice, pageLanguage: PageLanguage): string {
  if (notice.reason !== 'different-account') {
    return pageLanguage.text(`signInFailure.${notice.reason}`)
  }
  const { role, jobAccount, usedAccount } = notice
  return pageLanguage.text('jobState.differentAccount', {
    account: accountText(role, pageLanguage),
    jobName: jobAccount.displayName,
    jobId: jobAccount.accountIds.userId,
    usedName: usedAccount.displayName,
    usedId: usedAccount.accountIds.userId,
  })
}
