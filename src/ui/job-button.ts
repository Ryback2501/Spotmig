import { isPause, type JobState, resumeTime } from '../engine/job-state.ts'
import type { TextKey } from '../i18n/dictionary.ts'
import type { PageLanguage } from '../i18n/page-language.ts'
import type { Role } from '../spotify/spotify-request.ts'
import { accountText } from './account-text.ts'

export interface JobActions {
  pause(): void
  resume(): void
  signIn(role: Role): void
}

export interface DiscardableJobActions extends JobActions {
  discard(): void
}

type JobAction =
  { readonly kind: 'pause' | 'resume' } | { readonly kind: 'signIn'; readonly role: Role }

const TEXT_KEY_BY_ACTION: Readonly<Record<keyof JobActions, TextKey>> = {
  pause: 'pause.button',
  resume: 'resume.button',
  signIn: 'signIn.button',
}
const CHANGING_TEXT_KEY_BY_ACTION: Readonly<Record<keyof JobActions, TextKey>> = {
  pause: 'pause.pausing',
  resume: 'resume.resuming',
  signIn: 'signIn.signingIn',
}

function jobAction(jobState: JobState): JobAction {
  const role = jobState.state === 'sign-in-needed' ? jobState.roles[0] : undefined
  if (role !== undefined) {
    return { kind: 'signIn', role }
  }
  return { kind: isPause(jobState) ? 'resume' : 'pause' }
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
    const text = this.text()
    if (this.element.textContent !== text) {
      this.element.textContent = text
    }
    this.element.classList.toggle('main-button', isPause(this.jobState))
    this.element.ariaDisabled = this.canAct() ? null : 'true'
  }

  private act(): void {
    if (!this.canAct()) {
      return
    }
    this.isChanging = true
    this.refresh()
    const action = jobAction(this.jobState)
    if (action.kind === 'signIn') {
      this.jobActions.signIn(action.role)
    } else {
      this.jobActions[action.kind]()
    }
  }

  private canAct(): boolean {
    return !this.isChanging && Date.now() >= (resumeTime(this.jobState) ?? 0)
  }

  private text(): string {
    const textKeyByAction = this.isChanging ? CHANGING_TEXT_KEY_BY_ACTION : TEXT_KEY_BY_ACTION
    const action = jobAction(this.jobState)
    const key = textKeyByAction[action.kind]
    return action.kind === 'signIn'
      ? this.pageLanguage.text(key, { account: accountText(action.role, this.pageLanguage) })
      : this.pageLanguage.text(key)
  }
}
