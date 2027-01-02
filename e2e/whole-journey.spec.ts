import { expect, test } from '@playwright/test'

import { currentStep } from './demo-parts.ts'
import { startMigration } from './migration-parts.ts'
import { languageButton } from './page-parts.ts'
import { expectStoppedJob, waitForMigrated } from './reload-parts.ts'

test.setTimeout(60_000)

test('the demo goes from the first step to the last, with a reload and another language', async ({
  page,
}) => {
  const requestedUrls: string[] = []
  page.on('request', (request) => requestedUrls.push(request.url()))
  await startMigration(page)
  await waitForMigrated(page, 0)

  await page.reload()
  await expectStoppedJob(page)
  await languageButton(page, 'Español').click()
  await page.getByRole('button', { name: 'Reanudar' }).click()

  await expect(page.getByRole('heading', { name: 'Resultado', exact: true })).toBeVisible({
    timeout: 30_000,
  })
  await expect(currentStep(page)).toHaveText(['Resultado'])
  await expect(page.getByText('495 migrados, 3 omitidos, 0 fallidos de 498')).toBeVisible()
  const outsideUrls = requestedUrls.filter(
    (url) => !url.startsWith('http://127.0.0.1:4173/Spotmig/') && !url.startsWith('data:'),
  )
  expect(outsideUrls).toEqual([])
})
