import { isPause, type JobState, resumeTime } from '../engine/job-state.ts'
import type { SignInNotice } from '../engine/stopped-job.ts'
import type { PageLanguage } from '../i18n/page-language.ts'
import { countdownText } from './countdown.ts'
import { JobButton, type DiscardableJobActions } from './job-button.ts'
import { jobStateText, type OwnTextKeys } from './job-state-text.ts'
import { liveRegion, showLiveText } from './live-text.ts'
import { signInNoticeText } from './sign-in-notice-text.ts'
import { discardElements } from './warning-dialog.ts'

const MILLISECONDS_PER_SECOND = 1000
const LIMIT_STATES: readonly JobState['state'][] = [
  'waiting-rate-limit',
  'paused-rate-limit',
  'quota-exhausted',
]
const FAILURE_STATES: readonly JobState['state'][] = [
  'paused-connection',
  'paused-storage',
  'paused-forbidden',
  'paused-error',
  'sign-in-needed',
]

function awaitedTime(jobState: JobState): number | null {
  return jobState.state === 'waiting-rate-limit' ? jobState.until : resumeTime(jobState)
}

export class JobStateArea {
  readonly element = document.createElement('div')
  private readonly pageLanguage: PageLanguage
  private readonly ownTextKeys: OwnTextKeys
  private readonly stateLine = liveRegion('job-state')
  private readonly noticeLine = liveRegion('job-notice')
  private readonly countdown = document.createElement('p')
  private readonly jobButton: JobButton
  private readonly discardButton: HTMLButtonElement
  private jobState: JobState = { state: 'running' }
  private notices: readonly SignInNotice[] = []
  private countdownTimer: ReturnType<typeof setTimeout> | undefined

  constructor(
    pageLanguage: PageLanguage,
    ownTextKeys: OwnTextKeys,
    jobActions: DiscardableJobActions,
  ) {
    this.pageLanguage = pageLanguage
    this.ownTextKeys = ownTextKeys
    this.jobButton = new JobButton(pageLanguage, {
      ...jobActions,
      resume: () => {
        this.discardButton.hidden = true
        jobActions.resume()
      },
      signIn: (role) => {
        this.discardButton.hidden = true
        jobActions.signIn(role)
      },
    })
    this.countdown.className = 'job-countdown'
    this.countdown.role = 'timer'
    this.element.className = 'job-state-area'
    const texts = document.createElement('div')
    texts.append(this.noticeLine, this.stateLine, this.countdown)
    const [button, warning] = discardElements(pageLanguage, () => {
      jobActions.discard()
    })
    this.discardButton = button
    this.discardButton.hidden = true
    const actions = document.createElement('div')
    actions.className = 'actions'
    actions.append(this.jobButton.element, this.discardButton, warning)
    this.element.append(texts, actions)
    pageLanguage.follow(() => {
      this.refresh()
    })
  }

  show(jobState: JobState): void {
    this.jobState = jobState
    this.notices = []
    this.jobButton.show(jobState)
    this.discardButton.hidden = !isPause(jobState)
    this.element.classList.toggle('is-paused', isPause(jobState))
    this.element.classList.toggle('needs-sign-in', jobState.state === 'sign-in-needed')
    this.refresh()
  }

  explain(notices: readonly SignInNotice[]): void {
    this.notices = notices
    this.refresh()
  }

  private refresh(): void {
    clearTimeout(this.countdownTimer)
    const remainingMilliseconds = (awaitedTime(this.jobState) ?? 0) - Date.now()
    const noticeTexts = this.notices.map((notice) => signInNoticeText(notice, this.pageLanguage))
    showLiveText(this.noticeLine, noticeTexts.join(' '))
    showLiveText(this.stateLine, jobStateText(this.jobState, this.ownTextKeys, this.pageLanguage))
    this.stateLine.classList.toggle('is-warning', LIMIT_STATES.includes(this.jobState.state))
    this.stateLine.classList.toggle('is-error', FAILURE_STATES.includes(this.jobState.state))
    this.countdown.hidden = this.jobState.state !== 'waiting-rate-limit'
    this.countdown.textContent = this.pageLanguage.text('countdown.remaining', {
      time: countdownText(remainingMilliseconds),
    })
    this.jobButton.refresh()
    if (remainingMilliseconds > 0) {
      this.refreshAtNextSecond(remainingMilliseconds)
    }
  }

  private refreshAtNextSecond(remainingMilliseconds: number): void {
    const untilNextSecond = remainingMilliseconds % MILLISECONDS_PER_SECOND
    this.countdownTimer = setTimeout(() => {
      this.refresh()
    }, untilNextSecond || MILLISECONDS_PER_SECOND)
  }
}
