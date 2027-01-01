import { type JobStep, runningStep } from '../engine/job-step.ts'
import type { MigrationUpdate } from '../engine/progress-update.ts'

export function nextShownStep(
  { step, steps }: Pick<MigrationUpdate, 'step' | 'steps'>,
  shownStep: JobStep | null,
): JobStep | null {
  if (step !== null) {
    return step
  }
  const isStillWorkedOn = shownStep !== null && !shownStep.isProcessed
  return isStillWorkedOn ? shownStep : (runningStep(steps) ?? shownStep)
}
