import { isPause, type JobState, resumeTime } from '../engine/job-state.ts'
import type { TextKey } from '../i18n/dictionary.ts'
import type { PageLanguage } from '../i18n/page-language.ts'
import type { Role } from '../spotify/spotify-request.ts'

export interface JobActions {
  pause(): void
  resume(): void
  signIn(role: Role): void
}

type JobAction = keyof JobActions

const TEXT_KEY_BY_ACTION: Readonly<Record<JobAction, TextKey>> = {
  pause: 'pause.button',
  resume: 'resume.button',
  signIn: 'signIn.button',
}
const CHANGING_TEXT_KEY_BY_ACTION: Readonly<Record<JobAction, TextKey>> = {
  pause: 'pause.pausing',
  resume: 'resume.resuming',
  signIn: 'signIn.signingIn',
}

function jobAction(jobState: JobState): JobAction {
  if (jobState.state === 'sign-in-needed') {
    return 'signIn'
  }
  return isPause(jobState) ? 'resume' : 'pause'
}

export class JobButton {
  readonly element = document.createElement('button')
  private readonly pageLanguage: PageLanguage
  private readonly jobActions: JobActions
  private jobState: JobState = { state: 'running' }
  private isChanging = false

  constructor(pageLanguage: PageLanguage, jobActions: JobActions) {
    this.pageLanguage = pageLanguage
    this.jobActions = jobActions
    this.element.type = 'button'
    this.element.addEventListener('click', ({ detail: clickCount }) => {
      if (clickCount <= 1) {
        this.act()
      }
    })
    this.element.addEventListener('keydown', (event) => {
      if (event.repeat && event.key === 'Enter') {
        event.preventDefault()
      }
    })
  }

  show(jobState: JobState): void {
    const staysUnpaused = !isPause(jobState) && !isPause(this.jobState)
    this.isChanging = this.isChanging && staysUnpaused
    this.jobState = jobState
    this.refresh()
  }

  refresh(): void {
    this.element.hidden = this.jobState.state === 'finished'
    this.element.textContent = this.pageLanguage.text(this.textKey())
    this.element.classList.toggle('main-button', isPause(this.jobState))
    this.element.ariaDisabled = this.canAct() ? null : 'true'
  }

  private act(): void {
    if (!this.canAct()) {
      return
    }
    this.isChanging = true
    this.refresh()
    if (this.jobState.state === 'sign-in-needed') {
      this.jobActions.signIn(this.jobState.role)
    } else if (isPause(this.jobState)) {
      this.jobActions.resume()
    } else {
      this.jobActions.pause()
    }
  }

  private canAct(): boolean {
    return !this.isChanging && Date.now() >= (resumeTime(this.jobState) ?? 0)
  }

  private textKey(): TextKey {
    const textKeyByAction = this.isChanging ? CHANGING_TEXT_KEY_BY_ACTION : TEXT_KEY_BY_ACTION
    return textKeyByAction[jobAction(this.jobState)]
  }
}
