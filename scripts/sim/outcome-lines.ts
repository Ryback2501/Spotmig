import type { AccountRefusal } from '../../src/engine/job-accounts.ts'
import type { JobState } from '../../src/engine/job-state.ts'
import type { JobOutcome } from '../../src/engine/pausable-job.ts'

export type SimulatedOutcome = JobOutcome | { readonly status: 'discarded' }

function stateDetails(jobState: JobState): string {
  switch (jobState.state) {
    case 'waiting-rate-limit':
      return `, until ${jobState.until} ms`
    case 'paused-rate-limit':
    case 'quota-exhausted':
      return jobState.notBefore === null ? '' : `, not before ${jobState.notBefore} ms`
    case 'running':
    case 'finished':
    case 'paused':
    case 'paused-connection':
    case 'paused-storage':
      return ''
    case 'paused-forbidden':
      return ` (${jobState.role})`
    case 'sign-in-needed':
      return ` (${jobState.roles.join(', ')})`
    case 'paused-error':
      return ` (${jobState.status})`
    case 'waiting-for-choice':
      return ` (${jobState.playlistName})`
  }
}

export function stateText(jobState: JobState): string {
  return `${jobState.state}${stateDetails(jobState)}`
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

export function outcomeLines(outcome: SimulatedOutcome): readonly string[] {
  switch (outcome.status) {
    case 'finished':
    case 'discarded':
      return []
    case 'paused':
      return [`State: ${stateText(outcome.pause)}`]
    case 'version-refused':
      return ['Resume refused: saved-by-newer-version']
    case 'refused':
      return [`Resume refused: not before ${outcome.notBefore} ms`]
    case 'accounts-refused':
      return [accountRefusalLine(outcome.refusal)]
  }
}
