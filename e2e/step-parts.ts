import { expect, type Page } from '@playwright/test'

import { button, connectBothAccounts, REVIEW_BUTTON, SNAPSHOT_BUTTON } from './demo-parts.ts'
import { startMigration, waitForEnd } from './migration-parts.ts'
import { waitForMigrated } from './reload-parts.ts'
import { openReview } from './review-parts.ts'
import { changeTimeSpeed, speedUpTime } from './time-parts.ts'

const ALMOST_STOPPED = 0.01

interface OpenedStep {
  readonly name: string
  open(page: Page): Promise<void>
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
      await expect(button(page, REVIEW_BUTTON)).toBeVisible()
    },
  },
  { name: '4-review', open: openReview },
  {
    name: '5-migration',
    open: async (page) => {
      await startMigration(page)
      await waitForMigrated(page, 0)
      await changeTimeSpeed(page, ALMOST_STOPPED)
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
