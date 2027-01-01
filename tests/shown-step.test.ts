import { expect, it } from 'vitest'

import type { JobStep } from '../src/engine/job-step.ts'
import { nextShownStep } from '../src/ui/shown-step.ts'

function stepOf(name: string, isProcessed: boolean): JobStep {
  return {
    container: { kind: 'playlist', id: name, name },
    migratableCount: 5,
    figures: { migratedCount: 0, skippedCount: 0, failedCount: 0, totalCount: 5 },
    isProcessed,
  }
}

const FOCUS = stepOf('Focus', true)
const EDITED = stepOf('Edited', false)
const SHORT_LIST = stepOf('Short list', false)

it('is the step that has just changed', () => {
  const update = { steps: [FOCUS, SHORT_LIST], step: FOCUS }

  expect(nextShownStep(update, SHORT_LIST)).toBe(FOCUS)
})

it('is the running step at the start', () => {
  expect(nextShownStep({ steps: [FOCUS, SHORT_LIST], step: null }, null)).toBe(SHORT_LIST)
})

it('moves on from a processed step when the job waits or stops', () => {
  expect(nextShownStep({ steps: [FOCUS, SHORT_LIST], step: null }, FOCUS)).toBe(SHORT_LIST)
})

it('stays at the step where the job waits, after an edited playlist that is not processed', () => {
  const update = { steps: [EDITED, FOCUS, SHORT_LIST], step: null }

  expect(nextShownStep(update, SHORT_LIST)).toBe(SHORT_LIST)
})

it('stays at the last step when every step is processed', () => {
  expect(nextShownStep({ steps: [FOCUS], step: null }, FOCUS)).toBe(FOCUS)
})
