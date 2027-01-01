import { expect, type Page, test } from '@playwright/test'

import {
  button,
  currentStep,
  REVIEW_BUTTON,
  SNAPSHOT_BUTTON,
  SNAPSHOT_TIMEOUT,
} from './demo-parts.ts'
import { RESUME_BUTTON } from './migration-parts.ts'
import { CONFIRM_BUTTON, discardButton, expectStoppedJob, storedKeys } from './reload-parts.ts'
import {
  chooseAccount,
  openSpotifyServer,
  signInToBothAccounts,
  SOURCE_SIGN_IN_BUTTON,
} from './spotify-parts.ts'

const CHANGE_CLIENT_ID_BUTTON = 'Change the Client ID'

test.setTimeout(60_000)

async function startSnapshot(page: Page): Promise<void> {
  await signInToBothAccounts(page)
  await button(page, SNAPSHOT_BUTTON).click()
  await expect(page.getByRole('list').getByText('Road trip')).toBeVisible()
}

async function saveNewerRecord(page: Page): Promise<void> {
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        const opening = indexedDB.open('spotmig')
        opening.addEventListener('success', () => {
          const transaction = opening.result.transaction('records', 'readwrite')
          transaction
            .objectStore('records')
            .put({ schemaVersion: 2, value: 'new' }, 'spotmig:anything')
          transaction.addEventListener('complete', () => {
            opening.result.close()
            resolve()
          })
        })
      }),
  )
}

test('my unfinished snapshot opens after a reload, sends nothing, and goes on', async ({
  page,
  context,
}) => {
  const spotifyServer = await openSpotifyServer(context)
  await startSnapshot(page)

  await page.reload()

  await expectStoppedJob(page)
  await expect(button(page, CHANGE_CLIENT_ID_BUTTON)).toHaveCount(0)
  const requestCount = spotifyServer.apiRequests.length
  await page.waitForTimeout(500)
  expect(spotifyServer.apiRequests).toHaveLength(requestCount)
  await button(page, RESUME_BUTTON).click()
  await expect(button(page, REVIEW_BUTTON)).toBeVisible(SNAPSHOT_TIMEOUT)
  await page.reload()
  await expect(currentStep(page)).toHaveText(['Review'])
  await expect(button(page, CHANGE_CLIENT_ID_BUTTON)).toHaveCount(0)
})

test('after Discard both accounts stay connected, and the Client ID can be changed', async ({
  page,
  context,
}) => {
  await openSpotifyServer(context)
  await startSnapshot(page)
  await page.reload()

  await discardButton(page).click()
  await page.getByRole('button', { name: CONFIRM_BUTTON }).click()

  await expect(currentStep(page)).toHaveText(['Connect'])
  await expect(button(page, SNAPSHOT_BUTTON)).toBeEnabled()
  expect(await storedKeys(page)).toEqual([])
  await button(page, CHANGE_CLIENT_ID_BUTTON).click()
  await expect(currentStep(page)).toHaveText(['Setup'])
})

test('a sign-in that fails is explained at the unfinished job, with no other Client ID offered', async ({
  page,
  context,
}) => {
  await openSpotifyServer(context)
  await startSnapshot(page)

  await page.goto('./?error=access_denied&state=y')

  await expect(page.getByText('You did not give permission')).toBeVisible()
  await expect(currentStep(page)).toHaveText(['Snapshot'])
  await expect(button(page, CHANGE_CLIENT_ID_BUTTON)).toHaveCount(0)
  await expectStoppedJob(page)
})

test('a snapshot that needed a sign-in goes on by itself after it', async ({ page, context }) => {
  const spotifyServer = await openSpotifyServer(context)
  await startSnapshot(page)
  spotifyServer.refuseRequests(401)
  await expect(button(page, SOURCE_SIGN_IN_BUTTON)).toBeVisible()
  spotifyServer.acceptRequests()

  await button(page, SOURCE_SIGN_IN_BUTTON).click()
  await chooseAccount(page, 'Demo Source')

  await expect(button(page, REVIEW_BUTTON)).toBeVisible(SNAPSHOT_TIMEOUT)
})

test('a job that a newer version saved is left as it is', async ({ page, context }) => {
  await openSpotifyServer(context)
  await startSnapshot(page)
  await page.goto('about:blank')
  await page.goto('./')
  await expectStoppedJob(page)
  await saveNewerRecord(page)
  const keysBefore = await storedKeys(page)

  await page.reload()

  await expect(page.getByRole('heading', { name: 'The app must be updated' })).toBeVisible()
  await expect(page.getByRole('main').getByRole('button')).toHaveCount(0)
  expect(await storedKeys(page)).toEqual(keysBefore)
})
