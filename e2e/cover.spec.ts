import { readFile } from 'node:fs/promises'

import { expect, type Page, test } from '@playwright/test'
import ts from 'typescript'

const COVER_ADDRESS = 'http://covers.test/cover.svg'
const COVER_IMAGE = '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"/>'

async function showCover(page: Page, coverUrl: string | null): Promise<void> {
  const source = await readFile('src/ui/cover.ts', 'utf8')
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2023 },
  })
  await page.evaluate(
    async ({ moduleUrl, url }) => {
      const { cover } = await import(moduleUrl)
      document.body.append(cover(url))
    },
    { moduleUrl: `data:text/javascript,${encodeURIComponent(outputText)}`, url: coverUrl },
  )
}

test('a cover is its image', async ({ page }) => {
  await page.route(COVER_ADDRESS, (route) =>
    route.fulfill({ contentType: 'image/svg+xml', body: COVER_IMAGE }),
  )

  await showCover(page, COVER_ADDRESS)

  await expect(page.locator('.cover img')).toHaveJSProperty('naturalWidth', 64)
  await expect(page.locator('.cover svg')).toHaveCount(0)
})

test('a cover without an image is a placeholder', async ({ page }) => {
  await showCover(page, null)

  await expect(page.locator('.cover svg')).toHaveCount(1)
  await expect(page.locator('.cover img')).toHaveCount(0)
})

test('an image that does not load becomes the placeholder', async ({ page }) => {
  await page.route(COVER_ADDRESS, (route) => route.abort())

  await showCover(page, COVER_ADDRESS)

  await expect(page.locator('.cover svg')).toHaveCount(1)
  await expect(page.locator('.cover img')).toHaveCount(0)
})

test('an image is asked for only when it is near the visible part', async ({ page }) => {
  const requestedUrls: string[] = []
  await page.route(COVER_ADDRESS, (route) => {
    requestedUrls.push(route.request().url())
    return route.fulfill({ contentType: 'image/svg+xml', body: COVER_IMAGE })
  })
  await page.evaluate(() => {
    const spacer = document.createElement('div')
    spacer.style.height = '20000px'
    document.body.append(spacer)
  })

  await showCover(page, COVER_ADDRESS)
  await page.waitForTimeout(500)
  expect(requestedUrls).toEqual([])
  await page.locator('.cover').scrollIntoViewIfNeeded()

  await expect(page.locator('.cover img')).toHaveJSProperty('naturalWidth', 64)
  expect(requestedUrls).toEqual([COVER_ADDRESS])
})
