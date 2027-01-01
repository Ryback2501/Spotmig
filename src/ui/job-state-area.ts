import { isPause, type JobState, resumeTime } from '../engine/job-state.ts'
import type { TextKey } from '../i18n/dictionary.ts'
import type { PageLanguage } from '../i18n/page-language.ts'
import { countdownText } from './countdown.ts'
import { liveRegion, showLiveText } from './live-text.ts'
import { type JobActions, PauseButton } from './pause-button.ts'

const MILLISECONDS_PER_SECOND = 1000

type OwnTextKeys = Readonly<Record<'running' | 'finished', TextKey>>

function awaitedTime(jobState: JobState): number | null {
  return jobState.state === 'waiting-rate-limit' ? jobState.until : resumeTime(jobState)
}

function stateKey({ state }: JobState, ownTextKeys: OwnTextKeys): TextKey {
  switch (state) {
    case 'running':
    case 'finished':
      return ownTextKeys[state]
    case 'waiting-rate-limit':
      return 'jobState.waiting'
    case 'paused-rate-limit':
      return 'jobState.rateLimit'
    case 'quota-exhausted':
      return 'jobState.quota'
    case 'paused':
    case 'paused-connection':
    case 'paused-forbidden':
    case 'paused-error':
    case 'sign-in-needed':
    case 'waiting-for-choice':
      return 'jobState.paused'
  }
}

export class JobStateArea {
  readonly element = document.createElement('div')
  private readonly pageLanguage: PageLanguage
  private readonly ownTextKeys: OwnTextKeys
  private readonly stateLine = liveRegion('job-state')
  private readonly countdown = document.createElement('p')
  private readonly pauseButton: PauseButton
  private jobState: JobState = { state: 'running' }
  private countdownTimer: ReturnType<typeof setTimeout> | undefined

  constructor(pageLanguage: PageLanguage, ownTextKeys: OwnTextKeys, jobActions: JobActions) {
    this.pageLanguage = pageLanguage
    this.ownTextKeys = ownTextKeys
    this.pauseButton = new PauseButton(pageLanguage, jobActions)
    this.countdown.className = 'job-countdown'
    this.countdown.role = 'timer'
    this.element.className = 'job-state-area'
    const texts = document.createElement('div')
    texts.append(this.stateLine, this.countdown)
    this.element.append(texts, this.pauseButton.element)
    pageLanguage.follow(() => {
      this.refresh()
    })
  }

  show(jobState: JobState): void {
    this.jobState = jobState
    this.pauseButton.show(jobState)
    this.refresh()
  }

  private refresh(): void {
    clearTimeout(this.countdownTimer)
    const remainingMilliseconds = (awaitedTime(this.jobState) ?? 0) - Date.now()
    showLiveText(this.stateLine, this.stateText())
    this.stateLine.classList.toggle('is-warning', this.hasSpotifyLimit())
    this.countdown.hidden = this.jobState.state !== 'waiting-rate-limit'
    this.countdown.textContent = this.pageLanguage.text('countdown.remaining', {
      time: countdownText(remainingMilliseconds),
    })
    this.pauseButton.refresh()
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

  private hasSpotifyLimit(): boolean {
    return ['waiting-rate-limit', 'paused-rate-limit', 'quota-exhausted'].includes(
      this.jobState.state,
    )
  }

  private stateText(): string {
    const stateText = this.pageLanguage.text(stateKey(this.jobState, this.ownTextKeys))
    return isPause(this.jobState) && 'notBefore' in this.jobState
      ? `${stateText} ${this.resumeText(this.jobState.notBefore)}`
      : stateText
  }

  private resumeText(notBefore: number | null): string {
    if (notBefore === null) {
      return this.pageLanguage.text('resume.unknown')
    }
    return Date.now() < notBefore
      ? this.pageLanguage.text('resume.from', { time: this.pageLanguage.dateTimeText(notBefore) })
      : this.pageLanguage.text('resume.now')
  }
}
