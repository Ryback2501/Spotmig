import { type BrowserContext, expect, type Locator, type Page, test } from '@playwright/test'

import { button, currentStep } from './demo-parts.ts'
import { openList, rowAt } from './list-parts.ts'
import { expectCompleteMigration } from './migration-parts.ts'
import { PAGE_ADDRESS } from './page-parts.ts'
import { openReview, START_BUTTON } from './review-parts.ts'
import { openRealReview, openSpotifyServer } from './spotify-parts.ts'

const POLICY_AT_THE_TOP =
  /<head>\s*<meta http-equiv="Content-Security-Policy" content="([^"]+)" \/>/
const COVER_IMAGE = '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"/>'

test.setTimeout(60_000)

async function recordBlockedRequests(context: BrowserContext): Promise<readonly string[]> {
  const blockedRequests: string[] = []
  await context.exposeFunction('reportBlockedRequest', (blockedRequest: string) => {
    blockedRequests.push(blockedRequest)
  })
  await context.addInitScript(() => {
    document.addEventListener('securitypolicyviolation', ({ effectiveDirective, blockedURI }) => {
      Reflect.get(window, 'reportBlockedRequest')(`${effectiveDirective} ${blockedURI}`)
    })
  })
  return blockedRequests
}

async function serveCover(context: BrowserContext, address: string): Promise<void> {
  await context.route(address, (route) =>
    route.fulfill({ contentType: 'image/svg+xml', body: COVER_IMAGE }),
  )
}

async function openRealReviewWithCovers(page: Page, coverAddress: string): Promise<void> {
  const spotifyServer = await openSpotifyServer(page.context())
  spotifyServer.showCoversFrom(coverAddress)
  await serveCover(page.context(), coverAddress)
  await openRealReview(page)
}

async function openFirstCover(page: Page): Promise<Locator> {
  const list = await openList(page, 'Road trip')
  return rowAt(list, 1).locator('.cover')
}

test('the built page starts with a policy that allows only the app and Spotify', async ({
  request,
}) => {
  const builtPage = await (await request.get(PAGE_ADDRESS)).text()

  const policy = POLICY_AT_THE_TOP.exec(builtPage)?.[1]?.split('; ')

  expect(policy).toEqual([
    "default-src 'none'",
    'connect-src https://api.spotify.com https://accounts.spotify.com',
    "img-src 'self' data: https://*.scdn.co https://*.spotifycdn.com",
    "script-src 'self'",
    "style-src 'self'",
    "manifest-src 'self'",
    "worker-src 'self'",
    "form-action 'none'",
    "base-uri 'none'",
  ])
})

test('a request to another address is blocked', async ({ page, context }) => {
  const blockedRequests = await recordBlockedRequests(context)
  await context.route('https://example.com/', (route) =>
    route.fulfill({ headers: { 'access-control-allow-origin': '*' }, body: 'an answer' }),
  )
  await page.goto('./')

  const outcome = await page.evaluate(() =>
    fetch('https://example.com').then(
      (response) => response.text(),
      (error: unknown) => String(error),
    ),
  )

  expect(outcome).toBe('TypeError: Failed to fetch')
  await expect.poll(() => blockedRequests).toEqual(['connect-src https://example.com/'])
})

test('a script and a style written inside the page are blocked', async ({ page, context }) => {
  const blockedRequests = await recordBlockedRequests(context)
  await page.goto('./')

  await page.evaluate(() => {
    const script = document.createElement('script')
    script.textContent = 'document.title = "changed by a script"'
    const style = document.createElement('style')
    style.textContent = 'body { display: none }'
    document.head.append(script, style)
  })

  await expect
    .poll(() => blockedRequests.toSorted())
    .toEqual(['script-src-elem inline', 'style-src-elem inline'])
  await expect(page).toHaveTitle('Spotmig: copy your Spotify library')
  await expect(page.getByRole('heading', { name: 'Spotmig' })).toBeVisible()
})

test('a plugin, a form and a changed base address are blocked', async ({ page, context }) => {
  const blockedRequests = await recordBlockedRequests(context)
  await page.goto('./')

  await page.evaluate(() => {
    const plugin = document.createElement('object')
    plugin.data = './icons/icon-192.png'
    const base = document.createElement('base')
    base.href = 'https://example.com/'
    const form = document.createElement('form')
    form.method = 'post'
    form.action = './form'
    document.body.append(plugin, base, form)
    form.submit()
  })

  await expect
    .poll(() => blockedRequests.toSorted())
    .toEqual([
      'base-uri https://example.com/',
      `form-action ${PAGE_ADDRESS}form`,
      `object-src ${PAGE_ADDRESS}icons/icon-192.png`,
    ])
  expect(await page.evaluate(() => document.baseURI)).toBe(PAGE_ADDRESS)
})

test('a snapshot with my accounts works, its covers are shown, and nothing is blocked', async ({
  page,
  context,
}) => {
  const blockedRequests = await recordBlockedRequests(context)

  await openRealReviewWithCovers(page, 'https://i.scdn.co/image/cover')

  const cover = await openFirstCover(page)
  await expect(cover.locator('img')).toHaveJSProperty('naturalWidth', 64)
  expect(blockedRequests).toEqual([])
})

test("the covers of Spotify's other image server are shown", async ({ page, context }) => {
  const blockedRequests = await recordBlockedRequests(context)

  await openRealReviewWithCovers(page, 'https://image-cdn-ak.spotifycdn.com/image/cover')

  const cover = await openFirstCover(page)
  await expect(cover.locator('img')).toHaveJSProperty('naturalWidth', 64)
  expect(blockedRequests).toEqual([])
})

test('a blocked cover shows the placeholder, and nothing else changes', async ({
  page,
  context,
}) => {
  const blockedRequests = await recordBlockedRequests(context)

  await openRealReviewWithCovers(page, 'https://covers.example/cover')

  const list = await openList(page, 'Road trip')
  await expect(rowAt(list, 1).locator('.cover svg')).toHaveCount(1)
  await expect(rowAt(list, 1).locator('.cover img')).toHaveCount(0)
  await expect(rowAt(list, 1)).toContainText('Midnight Highway')
  await expect(currentStep(page)).toHaveText(['Review'])
  expect(new Set(blockedRequests)).toEqual(new Set(['img-src https://covers.example/cover']))
})

test.describe('with the service worker', () => {
  test.use({ serviceWorkers: 'allow' })

  test('the whole demo works, also without a connection, and nothing is blocked', async ({
    page,
    context,
  }) => {
    const blockedRequests = await recordBlockedRequests(context)

    await openReview(page)
    const cover = await openFirstCover(page)
    await expect(cover.locator('img')).toHaveJSProperty('naturalWidth', 64)
    await page.keyboard.press('Escape')
    await button(page, START_BUTTON).click()
    await expectCompleteMigration(page)
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready
    })
    await context.setOffline(true)
    await page.reload()

    await expectCompleteMigration(page)
    expect(blockedRequests).toEqual([])
  })
})

test('the development server does not use the policy', async ({ request }) => {
  const developmentPage = await (await request.get('http://127.0.0.1:5173/')).text()

  expect(developmentPage).toContain('<title>Spotmig</title>')
  expect(developmentPage).not.toContain('Content-Security-Policy')
})
