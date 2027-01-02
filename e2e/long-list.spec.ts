import { expect, type Locator, type Page, test } from '@playwright/test'

import { demoAccount } from '../src/fake/demo-account.ts'
import {
  button,
  connectBothAccounts,
  REVIEW_BUTTON,
  SNAPSHOT_BUTTON,
  SNAPSHOT_TIMEOUT,
} from './demo-parts.ts'
import {
  blankFrameCount,
  hiddenReasonCount,
  openButton,
  openList,
  rowAt,
  rowTextsWhileScrolling,
  scrollToShare,
  visiblePositions,
} from './list-parts.ts'
import { waitForEnd } from './migration-parts.ts'
import { isGreen, languageButton, shownColours } from './page-parts.ts'
import { choice, likedOrder, openReview, planTotal, START_BUTTON } from './review-parts.ts'
import { speedUpTime } from './time-parts.ts'

const LARGE_LIBRARY = './?demo&library=large'
const PHONE = { width: 320, height: 640 }
const WIDE_SCREEN = { width: 1280, height: 800 }
const LONG_NAME =
  'Songs for a very long drive along the coast, with friends, in the last days of summer'

test.setTimeout(60_000)

async function makeEverySecondEntryLocal(page: Page): Promise<void> {
  await page.evaluate(async () => {
    const database = await new Promise<IDBDatabase>((resolve) => {
      const request = indexedDB.open('spotmig:demo:large')
      request.onsuccess = () => {
        resolve(request.result)
      }
    })
    await new Promise<void>((resolve) => {
      const transaction = database.transaction('records', 'readwrite')
      const pages = transaction
        .objectStore('records')
        .openCursor(
          IDBKeyRange.bound(
            'spotmig:demo:large:entry-page:',
            'spotmig:demo:large:entry-page:\uffff',
          ),
        )
      pages.onsuccess = () => {
        const cursor = pages.result
        if (cursor !== null) {
          for (const entry of cursor.value.value.values) {
            entry.skipReason = entry.position % 2 === 1 ? 'local-file' : null
          }
          cursor.update(cursor.value)
          cursor.continue()
        }
      }
      transaction.oncomplete = () => {
        resolve()
      }
    })
    database.close()
  })
}

async function openReviewOfLocalEntries(page: Page): Promise<Locator> {
  await speedUpTime(page)
  await page.goto(LARGE_LIBRARY)
  await connectBothAccounts(page)
  await button(page, SNAPSHOT_BUTTON).click()
  await expect(button(page, REVIEW_BUTTON)).toBeVisible(SNAPSHOT_TIMEOUT)
  await makeEverySecondEntryLocal(page)
  await button(page, REVIEW_BUTTON).click()
  await expect(page.getByRole('heading', { name: 'Choose what to migrate' })).toBeVisible()
  await expect(planTotal(page)).toContainText('2,500 skipped')
  return page.getByRole('group', { name: 'What will be skipped' })
}

test('a playlist opens with every entry in order, and the skipped ones say why', async ({
  page,
}) => {
  await openReview(page)

  const list = await openList(page, 'Road trip')

  await expect(rowAt(list, 1)).toHaveAttribute('aria-setsize', '250')
  await expect(rowAt(list, 1)).toContainText('Midnight Highway')
  await expect(rowAt(list, 1)).toContainText('The Lanterns')
  await expect(rowAt(list, 1).locator('.cover img')).toHaveCount(1)
  const texts = await rowTextsWhileScrolling(list)
  const [roadTrip] = demoAccount().playlists
  const titles = roadTrip?.entries.map(({ item }) => item?.name ?? 'Item with no name') ?? []
  expect(titles).toHaveLength(250)
  expect(texts.map((text, index) => text.startsWith(`${index + 1} ${titles[index]}`))).toEqual(
    titles.map(() => true),
  )
  expect(texts[120]).toBe('121 Kitchen Recording Local file · Garage Band')
  expect(texts[200]).toBe('201 Item with no name No longer available')
  expect(texts.filter((text) => /Local file|No longer available/.test(text))).toHaveLength(2)
})

test('each category opens too, and one with nothing in it has no button', async ({ page }) => {
  await openReview(page)

  const likedSongs = await openList(page, 'Liked Songs')
  await expect(rowAt(likedSongs, 1)).toHaveAttribute('aria-setsize', '120')
  expect((await rowTextsWhileScrolling(likedSongs))[30]).toContain('No longer available')
  await page.keyboard.press('Escape')
  const followedPlaylists = await openList(page, 'Followed playlists')
  await expect(followedPlaylists.getByRole('listitem')).toHaveCount(2)
  await expect(rowAt(followedPlaylists, 1)).toContainText("Friends' mix")
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(openButton(page, 'My playlists')).toHaveCount(0)

  await openReview(page, LARGE_LIBRARY)
  await expect(openButton(page, 'Liked Songs')).toBeVisible()
  await expect(openButton(page, 'Albums')).toHaveCount(0)
})

test('the last of 5,000 entries shows at once, with at most 100 rows in the page', async ({
  page,
}) => {
  await openReview(page, LARGE_LIBRARY)
  const list = await openList(page, 'Everything')

  await scrollToShare(list, 1)

  expect((await visiblePositions(list)).at(-1)).toBe(5000)
  await expect(rowAt(list, 5000)).toContainText('5,000')
  await expect(rowAt(list, 5000)).toHaveAttribute('aria-setsize', '5000')
  expect(await page.locator('li').count()).toBeLessThanOrEqual(100)
  await scrollToShare(list, 0.5)
  expect((await visiblePositions(list)).at(0)).toBeGreaterThan(2400)
  expect(await page.locator('li').count()).toBeLessThanOrEqual(100)
})

test(
  'the list follows a fast scroll on a slow processor, with no blank area',
  { tag: '@chromium-only' },
  async ({ page }) => {
    await page.setViewportSize(PHONE)
    await openReview(page, LARGE_LIBRARY)
    const list = await openList(page, 'Everything')
    const session = await page.context().newCDPSession(page)
    await session.send('Emulation.setCPUThrottlingRate', { rate: 4 })

    expect(await blankFrameCount(list)).toBe(0)
    expect((await visiblePositions(list)).at(0)).toBeGreaterThan(400)
  },
)

test('a list opens with the keyboard, and End and Home reach its last and first row', async ({
  page,
}) => {
  await page.setViewportSize(PHONE)
  await openReview(page, LARGE_LIBRARY)
  await choice(page, 'Everything').focus()
  await page.keyboard.press('Tab')
  await expect(openButton(page, 'Everything')).toBeFocused()
  const buttonBox = await openButton(page, 'Everything').boundingBox()
  expect(buttonBox?.width).toBeGreaterThanOrEqual(44)
  expect(buttonBox?.height).toBeGreaterThanOrEqual(44)

  await page.keyboard.press('Enter')

  const list = page.getByRole('dialog').getByRole('group', { name: 'Everything' })
  await expect(list).toBeFocused()
  await page.keyboard.press('End')
  await expect(rowAt(list, 5000)).toBeInViewport({ ratio: 0.9 })
  await page.keyboard.press('Home')
  await expect(rowAt(list, 1)).toBeInViewport({ ratio: 0.9 })
  await expect(list).toBeFocused()
  expect((await shownColours(page)).filter(isGreen)).toEqual([])
})

test('closing the list returns to the same place in the review', async ({ page }) => {
  await page.setViewportSize(PHONE)
  await openReview(page)
  await choice(page, 'Albums').uncheck()
  await openButton(page, 'Podcasts').scrollIntoViewIfNeeded()
  const scrollTop = await page.evaluate(() => window.scrollY)
  expect(scrollTop).toBeGreaterThan(0)

  await openList(page, 'Podcasts')
  await page.getByRole('dialog').getByRole('button', { name: 'Close' }).click()

  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(openButton(page, 'Podcasts')).toBeFocused()
  expect(await page.evaluate(() => window.scrollY)).toBe(scrollTop)
  const list = await openList(page, 'Podcasts')
  await list.press('Escape')
  await expect(openButton(page, 'Podcasts')).toBeFocused()
  expect(await page.evaluate(() => window.scrollY)).toBe(scrollTop)
  await expect(choice(page, 'Albums')).not.toBeChecked()
})

test('turning the phone keeps the same entries in view', async ({ page }) => {
  await page.setViewportSize(PHONE)
  await openReview(page, LARGE_LIBRARY)
  const list = await openList(page, 'Everything')
  await scrollToShare(list, 0.3)
  const [firstPosition] = await visiblePositions(list)
  expect(firstPosition).toBeGreaterThan(1000)

  await page.setViewportSize({ width: 640, height: 320 })
  await expect.poll(async () => (await visiblePositions(list))[0]).toBe(firstPosition)
  await page.setViewportSize({ width: 1440, height: 900 })
  await expect.poll(async () => (await visiblePositions(list))[0]).toBe(firstPosition)
  await page.setViewportSize(PHONE)

  await expect.poll(async () => (await visiblePositions(list))[0]).toBe(firstPosition)
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth),
  ).toBeLessThanOrEqual(0)
  expect(await list.evaluate((element) => element.scrollWidth - element.clientWidth)).toBe(0)
})

test('opening lists in the demo asks nobody for a cover', async ({ page }) => {
  const requestedUrls: string[] = []
  page.on('request', (request) => requestedUrls.push(request.url()))
  await openReview(page)

  const list = await openList(page, 'Road trip')
  await scrollToShare(list, 1)
  await expect(rowAt(list, 249).locator('.cover img')).toHaveJSProperty('complete', true)

  const { origin } = new URL(page.url())
  const outsideUrls = requestedUrls.filter(
    (url) => !url.startsWith('data:') && new URL(url).origin !== origin,
  )
  expect(outsideUrls).toEqual([])
})

test('thousands of skipped entries are long lists, in the review and in the result', async ({
  page,
}) => {
  await page.setViewportSize(PHONE)
  const skippedList = await openReviewOfLocalEntries(page)
  await expect(rowAt(skippedList, 1)).toHaveAttribute('aria-setsize', '2500')
  await skippedList.focus()
  await page.keyboard.press('End')
  await expect(rowAt(skippedList, 2500)).toBeInViewport({ ratio: 0.9 })
  await expect(rowAt(skippedList, 2500)).toContainText('Everything · position 5,000')
  await expect(rowAt(skippedList, 2500)).toContainText('Local file: it is on a device')
  expect(await page.locator('li').count()).toBeLessThanOrEqual(100)
  await button(page, START_BUTTON).click()
  await waitForEnd(page)

  const unmigratedList = page.getByRole('group', { name: 'What was not migrated' })
  await expect(rowAt(unmigratedList, 1)).toHaveAttribute('aria-setsize', '2500')
  await unmigratedList.press('End')
  await expect(rowAt(unmigratedList, 2500)).toContainText('Everything · position 5,000')
  expect(await page.locator('li').count()).toBeLessThanOrEqual(100)
})

test('a long playlist name does not hide why an entry is skipped', async ({ page }) => {
  await page.setViewportSize(PHONE)
  const skippedList = await openReviewOfLocalEntries(page)
  await expect(rowAt(skippedList, 1)).toBeAttached()

  expect(await hiddenReasonCount(skippedList, LONG_NAME)).toBe(0)
  await page.setViewportSize({ width: 640, height: 800 })
  expect(await hiddenReasonCount(skippedList, LONG_NAME)).toBe(0)
})

test(
  'text of twice the size does not hide why an entry is skipped',
  { tag: '@chromium-only' },
  async ({ page }) => {
    await page.setViewportSize(PHONE)
    const session = await page.context().newCDPSession(page)
    await session.send('Page.setFontSizes', { fontSizes: { standard: 32 } })
    const skippedList = await openReviewOfLocalEntries(page)
    await expect(rowAt(skippedList, 1)).toBeAttached()

    expect(await hiddenReasonCount(skippedList, LONG_NAME)).toBe(0)
    await page.setViewportSize({ width: 700, height: 800 })
    expect(await hiddenReasonCount(skippedList, LONG_NAME)).toBe(0)
  },
)

test('the skipped entries stay in view after a choice, a new language and a new width', async ({
  page,
}) => {
  await page.setViewportSize(PHONE)
  const skippedList = await openReviewOfLocalEntries(page)
  await scrollToShare(skippedList, 0.9)
  const [firstPosition] = await visiblePositions(skippedList)
  expect(firstPosition).toBeGreaterThan(2000)

  await likedOrder(page, 'Exact order').check()
  await expect.poll(async () => (await visiblePositions(skippedList))[0]).toBe(firstPosition)
  await page.setViewportSize(WIDE_SCREEN)
  await expect.poll(async () => (await visiblePositions(skippedList))[0]).toBe(firstPosition)
  await page.setViewportSize(PHONE)
  await expect.poll(async () => (await visiblePositions(skippedList))[0]).toBe(firstPosition)
  await languageButton(page, 'Español').click()
  const spanishList = page.getByRole('group', { name: 'Lo que se omitirá' })
  await expect.poll(async () => (await visiblePositions(spanishList))[0]).toBe(firstPosition)
})

test('a long name leaves the close button whole', async ({ page }) => {
  await page.setViewportSize(PHONE)
  await openReview(page)
  await openList(page, 'Road trip')
  const closeButton = page.getByRole('dialog').getByRole('button', { name: 'Close' })
  const shortNameBox = await closeButton.boundingBox()

  await page
    .getByRole('dialog')
    .getByRole('heading')
    .evaluate((heading, name) => {
      heading.textContent = name
    }, LONG_NAME)

  const longNameBox = await closeButton.boundingBox()
  expect(longNameBox?.width).toBe(shortNameBox?.width)
  expect(longNameBox?.height).toBe(shortNameBox?.height)
})

test('the review does not scroll behind an opened list', async ({ page }) => {
  await page.setViewportSize(WIDE_SCREEN)
  await openReview(page)
  await openList(page, 'Followed playlists')
  const scrollTop = await page.evaluate(() => window.scrollY)

  await page.mouse.move(640, 70)
  await page.mouse.wheel(0, 300)
  await page.mouse.move(100, 400)
  await page.mouse.wheel(0, 300)
  await page.waitForTimeout(300)

  expect(await page.evaluate(() => window.scrollY)).toBe(scrollTop)
})

test('an opened list is in the chosen language, and the names are not translated', async ({
  page,
}) => {
  await openReview(page)
  await languageButton(page, 'Español').click()

  await button(page, 'Ver qué hay en Canciones que te gustan').click()
  const likedSongs = page.getByRole('dialog', { name: 'Canciones que te gustan' })
  await expect(likedSongs.getByRole('listitem').first()).toContainText('The Lanterns')
  await likedSongs.getByRole('button', { name: 'Cerrar' }).click()
  await button(page, 'Ver qué hay en Road trip').click()
  const roadTrip = page.getByRole('dialog', { name: 'Road trip' }).getByRole('group')

  const texts = await rowTextsWhileScrolling(roadTrip)
  expect(texts[120]).toBe('121 Kitchen Recording Archivo local · Garage Band')
  expect(texts[200]).toBe('201 Elemento sin nombre Ya no está disponible')
})
