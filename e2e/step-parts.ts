import { expect, type Page } from '@playwright/test'

import {
  button,
  connectBothAccounts,
  REVIEW_BUTTON,
  SNAPSHOT_BUTTON,
  SNAPSHOT_TIMEOUT,
} from './demo-parts.ts'
import { migrationState, PAUSE_BUTTON, startMigration, waitForEnd } from './migration-parts.ts'
import { expectStoppedJob, waitForMigrated } from './reload-parts.ts'
import { openReview, START_BUTTON } from './review-parts.ts'
import { changeTimeSpeed, speedUpTime } from './time-parts.ts'

const SLOW = 4
const ALMOST_STOPPED = 0.01

interface OpenedStep {
  readonly name: string
  open(page: Page): Promise<void>
}

async function startSlowMigration(page: Page): Promise<void> {
  await openReview(page)
  await changeTimeSpeed(page, SLOW)
  await button(page, START_BUTTON).click()
  await waitForMigrated(page, 0)
}

export const STEPS: readonly OpenedStep[] = [
  {
    name: '1-setup',
    open: async (page) => {
      await page.goto('./')
      await expect(page.getByRole('textbox')).toBeVisible()
    },
  },
  {
    name: '2-connect',
    open: async (page) => {
      await speedUpTime(page)
      await page.goto('./?demo')
      await connectBothAccounts(page)
    },
  },
  {
    name: '3-snapshot',
    open: async (page) => {
      await speedUpTime(page)
      await page.goto('./?demo')
      await connectBothAccounts(page)
      await button(page, SNAPSHOT_BUTTON).click()
      await expect(button(page, REVIEW_BUTTON)).toBeVisible(SNAPSHOT_TIMEOUT)
    },
  },
  { name: '4-review', open: openReview },
  {
    name: '5-migration',
    open: async (page) => {
      await startSlowMigration(page)
      await changeTimeSpeed(page, ALMOST_STOPPED)
      await expect(migrationState(page)).toHaveText('Running')
    },
  },
  {
    name: '5-migration-paused',
    open: async (page) => {
      await startSlowMigration(page)
      await button(page, PAUSE_BUTTON).click()
      await expectStoppedJob(page)
    },
  },
  {
    name: '6-result',
    open: async (page) => {
      await startMigration(page)
      await waitForEnd(page)
    },
  },
]
