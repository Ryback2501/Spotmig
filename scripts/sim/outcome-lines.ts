import type { AccountRefusal } from '../../src/engine/job-accounts.ts'
import type { JobPause } from '../../src/engine/job-pause.ts'
import type { JobOutcome } from '../../src/engine/pausable-job.ts'

function pauseText(pause: JobPause): string {
  switch (pause.state) {
    case 'paused-rate-limit':
    case 'quota-exhausted':
      return pause.notBefore === null ? '' : `, not before ${pause.notBefore} ms`
    case 'paused':
    case 'paused-connection':
      return ''
    case 'paused-forbidden':
    case 'sign-in-needed':
      return ` (${pause.role})`
    case 'paused-error':
      return ` (${pause.status})`
    case 'waiting-for-choice':
      return ` (${pause.playlistName})`
  }
}

function accountRefusalLine(refusal: AccountRefusal): string {
  switch (refusal.reason) {
    case 'same-account':
      return `Job refused: SOURCE and DESTINATION are the same account (${refusal.accountId})`
    case 'different-account': {
      const { role, accountId, storedAccountId } = refusal
      return `Resume refused: ${role} is ${accountId}, but this job started with ${storedAccountId}`
    }
  }
}

export function outcomeLines(outcome: JobOutcome): readonly string[] {
  switch (outcome.status) {
    case 'finished':
      return []
    case 'paused':
      return [`State: ${outcome.pause.state}${pauseText(outcome.pause)}`]
    case 'refused':
      return [`Resume refused: not before ${outcome.notBefore} ms`]
    case 'accounts-refused':
      return [accountRefusalLine(outcome.refusal)]
  }
}
