import { isPause, type JobState } from '../engine/job-state.ts'
import type { TextKey } from '../i18n/dictionary.ts'
import type { PageLanguage } from '../i18n/page-language.ts'
import { accountText } from './account-text.ts'

export type OwnTextKeys = Readonly<Record<'running' | 'finished', TextKey>>

function stateKey(jobState: JobState, ownTextKeys: OwnTextKeys): TextKey {
  switch (jobState.state) {
    case 'running':
    case 'finished':
      return ownTextKeys[jobState.state]
    case 'waiting-rate-limit':
      return 'jobState.waiting'
    case 'paused-rate-limit':
      return 'jobState.rateLimit'
    case 'quota-exhausted':
      return 'jobState.quota'
    case 'paused-connection':
      return 'jobState.connection'
    case 'paused-storage':
      return 'jobState.storage'
    case 'paused-forbidden':
      return 'jobState.forbidden'
    case 'sign-in-needed':
      return jobState.roles.length > 1 ? 'jobState.signInsNeeded' : 'jobState.signInNeeded'
    case 'paused-error':
      return 'jobState.error'
    case 'paused':
    case 'waiting-for-choice':
      return 'jobState.paused'
  }
}

function stateValues(
  jobState: JobState,
  pageLanguage: PageLanguage,
): Readonly<Record<string, string>> {
  if ('role' in jobState) {
    return { account: accountText(jobState.role, pageLanguage) }
  }
  if ('roles' in jobState) {
    const [account = '', otherAccount = ''] = jobState.roles.map((role) =>
      accountText(role, pageLanguage),
    )
    return { account, otherAccount }
  }
  return 'status' in jobState ? { status: String(jobState.status) } : {}
}

function resumeText(notBefore: number | null, pageLanguage: PageLanguage): string {
  if (notBefore === null) {
    return pageLanguage.text('resume.unknown')
  }
  return Date.now() < notBefore
    ? pageLanguage.text('resume.from', { time: pageLanguage.dateTimeText(notBefore) })
    : pageLanguage.text('resume.now')
}

export function jobStateText(
  jobState: JobState,
  ownTextKeys: OwnTextKeys,
  pageLanguage: PageLanguage,
): string {
  const stateText = pageLanguage.text(
    stateKey(jobState, ownTextKeys),
    stateValues(jobState, pageLanguage),
  )
  return isPause(jobState) && 'notBefore' in jobState
    ? `${stateText} ${resumeText(jobState.notBefore, pageLanguage)}`
    : stateText
}
