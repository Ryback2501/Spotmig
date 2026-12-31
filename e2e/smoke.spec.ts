import { expect, test } from '@playwright/test'

test('the production build shows the app name', async ({ page }) => {
  await page.goto('./')

  await expect(page.getByRole('heading', { name: 'Spotmig' })).toBeVisible()
})
