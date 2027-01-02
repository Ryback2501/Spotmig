import { expect, type Locator, type Page, test } from '@playwright/test'

import {
  button,
  connectBothAccounts,
  currentStep,
  DESTINATION_BUTTON,
  SNAPSHOT_BUTTON,
} from './demo-parts.ts'
import { expectCompleteMigration } from './migration-parts.ts'
import { isGreen, languageButton, overflowingElements, shownColours } from './page-parts.ts'
import { CONFIRM_BUTTON, discardButton } from './reload-parts.ts'
import { openReview, START_BUTTON } from './review-parts.ts'
import {
  DESTINATION_SIGN_IN_BUTTON,
  openRealReview,
  openSpotifyServer,
  signInToBothAccounts,
} from './spotify-parts.ts'
import { speedUpTime } from './time-parts.ts'

const REFUSING_DEMO = './?demo&problem=no-persistence'
const WARNING =
  'This browser may delete an unfinished job when space runs low. It is safer to finish it without long breaks.'
const SPANISH_WARNING =
  'Este navegador puede borrar un trabajo sin terminar cuando falte espacio. Es más seguro terminarlo sin pausas largas.'
const CLOSE_BUTTON = 'Close this warning'

interface BrowserAnswers {
  readonly isKept: boolean
  readonly answer: 'allowed' | 'refused' | 'none'
}

test.setTimeout(60_000)

function warning(page: Page): Locator {
  return page.getByText(WARNING)
}

async function answerRequests(page: Page, browserAnswers: BrowserAnswers): Promise<void> {
  await page.addInitScript(({ isKept, answer }) => {
    const requests: string[] = []
    const persist = (): Promise<boolean> => {
      requests.push('keep the data')
      return answer === 'none'
        ? new Promise(() => undefined)
        : Promise.resolve(answer === 'allowed')
    }
    Object.assign(window, { persistenceRequests: requests })
    Object.defineProperty(navigator, 'storage', {
      value: { persisted: () => Promise.resolve(isKept), persist },
    })
  }, browserAnswers)
}

function persistenceRequests(page: Page): Promise<readonly string[]> {
  return page.evaluate((): readonly string[] => Reflect.get(window, 'persistenceRequests'))
}

test('a refused request warns me, and the snapshot runs anyway', async ({ page }) => {
  await speedUpTime(page)
  await page.goto(REFUSING_DEMO)
  await connectBothAccounts(page)
  await expect(warning(page)).toHaveCount(0)

  await button(page, SNAPSHOT_BUTTON).click()

  await expect(warning(page)).toBeVisible()
  await expect(page.getByText('9 / 9')).toBeVisible({ timeout: 30_000 })
  await expect(warning(page)).toBeVisible()
})

test('a closed warning does not come back for this job', async ({ page }) => {
  await openReview(page, REFUSING_DEMO)

  await button(page, CLOSE_BUTTON).click()

  await expect(warning(page)).toHaveCount(0)
  await button(page, START_BUTTON).click()
  await expectCompleteMigration(page)
  await expect(warning(page)).toHaveCount(0)
  await page.reload()
  await expect(currentStep(page)).toHaveText(['Result'])
  await expect(warning(page)).toHaveCount(0)
})

test('the warning stays until I close it, also after a reload', async ({ page }) => {
  await openReview(page, REFUSING_DEMO)

  await page.reload()

  await expect(currentStep(page)).toHaveText(['Review'])
  await expect(warning(page)).toBeVisible()
  await button(page, START_BUTTON).click()
  await expectCompleteMigration(page)
  await expect(warning(page)).toHaveCount(1)
})

test('discarding the job takes its warning away, and the next job has its own', async ({
  page,
}) => {
  await openReview(page, REFUSING_DEMO)
  await expect(warning(page)).toBeVisible()

  await discardButton(page).click()
  await button(page, CONFIRM_BUTTON).click()

  await expect(currentStep(page)).toHaveText(['Connect'])
  await expect(warning(page)).toHaveCount(0)
  await button(page, SNAPSHOT_BUTTON).click()
  await expect(warning(page)).toBeVisible()
})

test('the normal demo asks the browser nothing and does not warn', async ({ page }) => {
  await answerRequests(page, { isKept: false, answer: 'refused' })

  await openReview(page)

  await expect(warning(page)).toHaveCount(0)
  expect(await persistenceRequests(page)).toEqual([])
})

test('with my accounts, a browser that refuses is asked once and warns me', async ({
  page,
  context,
}) => {
  await openSpotifyServer(context)
  await answerRequests(page, { isKept: false, answer: 'refused' })

  await openRealReview(page)

  await expect(warning(page)).toBeVisible()
  expect(await persistenceRequests(page)).toEqual(['keep the data'])
  await page.reload()
  await expect(warning(page)).toBeVisible()
  expect(await persistenceRequests(page)).toEqual([])
})

test('with my accounts, a browser that agrees does not warn', async ({ page, context }) => {
  await openSpotifyServer(context)
  await answerRequests(page, { isKept: false, answer: 'allowed' })

  await openRealReview(page)

  expect(await persistenceRequests(page)).toEqual(['keep the data'])
  await expect(warning(page)).toHaveCount(0)
  await page.reload()
  await expect(currentStep(page)).toHaveText(['Review'])
  await expect(warning(page)).toHaveCount(0)
})

test('a browser that already keeps the data is not asked again', async ({ page, context }) => {
  await openSpotifyServer(context)
  await answerRequests(page, { isKept: true, answer: 'refused' })

  await openRealReview(page)

  expect(await persistenceRequests(page)).toEqual([])
  await expect(warning(page)).toHaveCount(0)
})

test('a browser that cannot be asked warns me', async ({ page, context }) => {
  await openSpotifyServer(context)
  await page.addInitScript(() => {
    Reflect.deleteProperty(Navigator.prototype, 'storage')
  })

  await openRealReview(page)

  await expect(warning(page)).toBeVisible()
})

test('the snapshot does not wait for my answer to the browser', async ({ page, context }) => {
  await openSpotifyServer(context)
  await answerRequests(page, { isKept: false, answer: 'none' })

  await openRealReview(page)

  expect(await persistenceRequests(page)).toEqual(['keep the data'])
  await expect(warning(page)).toHaveCount(0)
  await page.reload()
  await expect(warning(page)).toBeVisible()
})

test('with no job, because a sign-in was lost, the connect step has no warning', async ({
  page,
  context,
}) => {
  await openSpotifyServer(context)
  await answerRequests(page, { isKept: false, answer: 'refused' })
  await signInToBothAccounts(page)
  await expect(button(page, SNAPSHOT_BUTTON)).toBeEnabled()
  await page.evaluate(() => {
    sessionStorage.removeItem('spotmig:tokens:DESTINATION')
  })
  await button(page, SNAPSHOT_BUTTON).click()
  await expect(warning(page)).toBeVisible()
  await expect(button(page, DESTINATION_SIGN_IN_BUTTON)).toBeVisible()

  await page.reload()

  await expect(button(page, DESTINATION_BUTTON)).toBeEnabled()
  await expect(warning(page)).toHaveCount(0)
})

test('a refusal that comes after I discard the job does not warn me', async ({ page, context }) => {
  await openSpotifyServer(context)
  await page.addInitScript(() => {
    const persist = (): Promise<boolean> =>
      new Promise((resolve) => {
        Object.assign(window, {
          refuseRequest: () => {
            resolve(false)
          },
        })
      })
    Object.defineProperty(navigator, 'storage', {
      value: { persisted: () => Promise.resolve(false), persist },
    })
  })
  await openRealReview(page)
  await discardButton(page).click()
  await button(page, CONFIRM_BUTTON).click()
  await expect(currentStep(page)).toHaveText(['Connect'])

  await page.evaluate(() => {
    Reflect.apply(Reflect.get(window, 'refuseRequest'), undefined, [])
  })

  await page.waitForTimeout(500)
  await expect(warning(page)).toHaveCount(0)
})

test('the warning is announced, translated, fits at 320 px and closes with the keyboard', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 640 })
  await openReview(page, REFUSING_DEMO)
  await expect(page.getByRole('alert').filter({ hasText: WARNING })).toBeVisible()

  await languageButton(page, 'Español').click()

  await expect(page.getByText(SPANISH_WARNING)).toBeVisible()
  expect(await overflowingElements(page)).toEqual([])
  expect((await shownColours(page)).filter(isGreen)).toEqual([])
  const closeButton = button(page, 'Cerrar este aviso')
  expect((await closeButton.boundingBox())?.height).toBeGreaterThanOrEqual(44)
  await closeButton.press('Enter')
  await expect(page.getByText(SPANISH_WARNING)).toHaveCount(0)
  await expect(page.locator(':focus')).toHaveText('Elige qué migrar')
})
