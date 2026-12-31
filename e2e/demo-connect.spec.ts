import { expect, test } from '@playwright/test'

import {
  button,
  connectBothAccounts,
  currentStep,
  DESTINATION_BUTTON,
  SNAPSHOT_BUTTON,
  SOURCE_BUTTON,
} from './demo-parts.ts'
import { languageButton } from './page-parts.ts'

test('the demo starts at the connect step, and only the source can be connected', async ({
  page,
}) => {
  await page.goto('./?demo')

  await expect(page.getByRole('banner').getByText('Demo mode')).toBeVisible()
  await expect(currentStep(page)).toHaveText(['Connect'])
  await expect(button(page, SOURCE_BUTTON)).toBeEnabled()
  await expect(button(page, DESTINATION_BUTTON)).toBeDisabled()
  await expect(button(page, SNAPSHOT_BUTTON)).toBeDisabled()
})

test('each connected account shows its name and id', async ({ page }) => {
  await page.goto('./?demo')

  await button(page, SOURCE_BUTTON).click()
  await expect(page.getByText('Connected: Demo Source (source)')).toBeVisible()
  await expect(button(page, SNAPSHOT_BUTTON)).toBeDisabled()
  await button(page, DESTINATION_BUTTON).click()

  await expect(page.getByText('Connected: Demo Destination (destination)')).toBeVisible()
  await expect(button(page, SNAPSHOT_BUTTON)).toBeEnabled()
  await languageButton(page, 'Español').click()
  await expect(page.getByText('Conectada: Demo Source (source)')).toBeVisible()
})

test('the same account twice is refused, and can be connected again', async ({ page }) => {
  await page.goto('./?demo&problem=same-account')
  const refusal = page.getByText('Both are the same account')

  await button(page, SOURCE_BUTTON).click()
  await button(page, DESTINATION_BUTTON).click()

  await expect(refusal).toBeVisible()
  await expect(button(page, SNAPSHOT_BUTTON)).toBeDisabled()
  await button(page, DESTINATION_BUTTON).click()
  await expect(refusal).toBeHidden()
  await expect(refusal).toBeVisible()
  await expect(button(page, SNAPSHOT_BUTTON)).toBeDisabled()
})

test('a problem that does not exist is named, and the demo does not start', async ({ page }) => {
  await page.goto('./?demo&problem=<b>nonsense</b>')

  await expect(page.getByText('no demo problem called “<b>nonsense</b>”')).toBeVisible()
  await expect(page.getByRole('banner').getByText('Demo mode')).toBeVisible()
  await expect(page.getByRole('main').getByRole('button')).toHaveCount(0)
})

test('a reload starts the demo from nothing', async ({ page }) => {
  await page.goto('./?demo')
  await connectBothAccounts(page)
  await button(page, SNAPSHOT_BUTTON).click()
  await expect(page.getByRole('list').getByText('Road trip')).toBeVisible()

  await page.reload()

  await expect(currentStep(page)).toHaveText(['Connect'])
  await connectBothAccounts(page)
  await button(page, SNAPSHOT_BUTTON).click()
  await expect(page.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '0')
})

test('the page without the demo has no demo label', async ({ page }) => {
  await page.goto('./')

  await expect(page.getByRole('heading', { name: 'Copy your Spotify library' })).toBeVisible()
  await expect(page.getByText('Demo mode')).toHaveCount(0)
})
