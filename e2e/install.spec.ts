import { expect, type Locator, type Page, test } from '@playwright/test'

import {
  isGreen,
  languageButton,
  overflowingElements,
  PAGE_ADDRESS,
  shownColours,
} from './page-parts.ts'
import { openReview } from './review-parts.ts'

const INSTRUCTIONS =
  'To install Spotmig, tap Share and then “Add to Home Screen”. Do it before you start a migration: the installed app does not see a job started in the browser.'
const SPANISH_INSTRUCTIONS =
  'Para instalar Spotmig, toca Compartir y después «Añadir a pantalla de inicio». Hazlo antes de empezar una migración: la app instalada no ve un trabajo empezado en el navegador.'
const REFUSAL = 'The browser could not install Spotmig. Look for the option in its menu.'
const SPANISH_REFUSAL = 'El navegador no pudo instalar Spotmig. Busca la opción en su menú.'
const IPHONE =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1'

function installButton(page: Page, name = 'Install'): Locator {
  return page.getByRole('banner').getByRole('button', { name, exact: true })
}

async function offerInstalling(page: Page): Promise<void> {
  await page.evaluate(() => {
    const prompts: string[] = []
    const prompt = (): Promise<unknown> => {
      prompts.push('asked')
      return Promise.resolve({ outcome: 'accepted' })
    }
    const offer = new Event('beforeinstallprompt', { cancelable: true })
    Object.assign(window, { installPrompts: prompts })
    window.dispatchEvent(Object.assign(offer, { prompt }))
  })
}

function installPrompts(page: Page): Promise<readonly string[]> {
  return page.evaluate((): readonly string[] => Reflect.get(window, 'installPrompts'))
}

function drawnArea(page: Page, iconAddress: string): Promise<{ reach: number; opacity: number }> {
  return page.evaluate(async (address) => {
    const icon = new Image()
    icon.src = address
    await icon.decode()
    const size = icon.naturalWidth
    const drawing = new OffscreenCanvas(size, size).getContext('2d')
    drawing?.drawImage(icon, 0, 0)
    const channels = drawing?.getImageData(0, 0, size, size).data ?? new Uint8ClampedArray()
    const pixels = Array.from({ length: size * size }, (_, index) => ({
      distance: Math.hypot((index % size) - size / 2, Math.floor(index / size) - size / 2) / size,
      isDrawn: channels.subarray(index * 4, index * 4 + 3).some((channel) => channel > 0),
      opacity: channels[index * 4 + 3] ?? 0,
    }))
    return pixels.reduce(
      ({ reach, opacity }, pixel) => ({
        reach: pixel.isDrawn ? Math.max(reach, pixel.distance) : reach,
        opacity: Math.min(opacity, pixel.opacity),
      }),
      { reach: 0, opacity: 255 },
    )
  }, iconAddress)
}

test(
  'the manifest has no errors, and every address is in the folder of the app',
  { tag: '@chromium-only' },
  async ({ page }) => {
    await page.goto('./')
    const session = await page.context().newCDPSession(page)

    const { url, errors, data = '{}' } = await session.send('Page.getAppManifest')

    expect(errors).toEqual([])
    expect(url).toBe('http://127.0.0.1:4173/Spotmig/manifest.webmanifest')
    expect(JSON.parse(data)).toMatchObject({
      id: 'Spotmig/',
      name: 'Spotmig',
      start_url: './',
      scope: './',
      display: 'standalone',
      theme_color: '#000000',
      background_color: '#000000',
    })
  },
)

test(
  'the browser finds nothing that stops installing',
  { tag: '@chromium-only' },
  async ({ playwright }) => {
    const context = await playwright.chromium.launchPersistentContext('', { channel: 'chromium' })
    const page = await context.newPage()
    await page.goto(PAGE_ADDRESS)
    const session = await context.newCDPSession(page)

    const { installabilityErrors } = await session.send('Page.getInstallabilityErrors')

    await context.close()
    expect(installabilityErrors).toEqual([])
  },
)

test('the icons have the sizes that Android, computers and iPhones ask for', async ({ page }) => {
  await page.goto('./')

  const response = await page.request.get('./manifest.webmanifest')
  const manifest: { icons: { src: string; sizes: string; purpose: string }[] } =
    await response.json()
  const icons = await page.evaluate(async (manifestIcons) => {
    const iconWidth = async (address: string): Promise<number> => {
      const image = new Image()
      image.src = address
      await image.decode()
      return image.naturalWidth
    }
    const appleIcon = document.querySelector<HTMLLinkElement>('link[rel="apple-touch-icon"]')
    return {
      manifest: await Promise.all(
        manifestIcons.map(async ({ src, sizes, purpose }) => [
          sizes,
          purpose,
          await iconWidth(src),
        ]),
      ),
      apple: await iconWidth(appleIcon?.href ?? ''),
    }
  }, manifest.icons)

  expect(icons).toEqual({
    manifest: [
      ['192x192', 'any', 192],
      ['512x512', 'any', 512],
      ['512x512', 'maskable', 512],
    ],
    apple: 180,
  })
})

test('the icon that can be cropped keeps its drawing inside the part that is always shown', async ({
  page,
}) => {
  await page.goto('./')

  const { reach, opacity } = await drawnArea(page, './icons/icon-maskable-512.png')

  expect(reach).toBeGreaterThan(0.2)
  expect(reach).toBeLessThan(0.4)
  expect(opacity).toBe(255)
})

test('the button appears when the browser offers installing, and goes away once it is used', async ({
  page,
}) => {
  await page.goto('./')
  await expect(installButton(page)).toBeHidden()

  await offerInstalling(page)
  await installButton(page).click()

  expect(await installPrompts(page)).toEqual(['asked'])
  await expect(installButton(page)).toBeHidden()
  await offerInstalling(page)
  await expect(installButton(page)).toBeVisible()
  await page.evaluate(() => window.dispatchEvent(new Event('appinstalled')))
  await expect(installButton(page)).toBeHidden()
})

test('a refusal of the browser is explained until it offers installing again', async ({ page }) => {
  await page.goto('./')
  await page.evaluate(() => {
    const prompt = (): Promise<unknown> =>
      Promise.reject(new DOMException('The offer is over', 'InvalidStateError'))
    const offer = new Event('beforeinstallprompt', { cancelable: true })
    window.dispatchEvent(Object.assign(offer, { prompt }))
  })

  await installButton(page).click()

  await expect(page.getByText(REFUSAL)).toBeVisible()
  await expect(page.getByRole('textbox')).toBeVisible()
  await languageButton(page, 'Español').click()
  await expect(page.getByText(SPANISH_REFUSAL)).toBeVisible()
  await offerInstalling(page)
  await expect(page.getByText(SPANISH_REFUSAL)).toBeHidden()
})

test('a browser that does not offer installing shows neither', async ({ page }) => {
  await openReview(page)

  await expect(installButton(page)).toBeHidden()
  await expect(page.getByText(INSTRUCTIONS)).toBeHidden()
})

test('the button is translated, fits at 320 px and works with the keyboard', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 })
  await page.goto('./?demo')
  await offerInstalling(page)

  await languageButton(page, 'Español').click()

  const button = installButton(page, 'Instalar')
  expect((await button.boundingBox())?.height).toBeGreaterThanOrEqual(44)
  expect(await overflowingElements(page)).toEqual([])
  await button.press('Enter')
  expect(await installPrompts(page)).toEqual(['asked'])
})

test.describe('on an iPhone', () => {
  test.use({ userAgent: IPHONE, viewport: { width: 320, height: 640 } })

  test('the instructions take the place of the button', async ({ page }) => {
    await page.goto('./')
    await offerInstalling(page)

    await expect(page.getByText(INSTRUCTIONS)).toBeVisible()
    await expect(installButton(page)).toBeHidden()
    await languageButton(page, 'Español').click()
    await expect(page.getByText(SPANISH_INSTRUCTIONS)).toBeVisible()
    expect(await overflowingElements(page)).toEqual([])
    expect((await shownColours(page)).filter(isGreen)).toEqual([])
  })

  test('the installed app does not show them', async ({ page }) => {
    await page.addInitScript(() => {
      const originalMatchMedia = window.matchMedia.bind(window)
      window.matchMedia = (query) =>
        originalMatchMedia(query === '(display-mode: standalone)' ? 'all' : query)
    })

    await page.goto('./')

    await expect(page.getByRole('textbox')).toBeVisible()
    await expect(page.getByText(INSTRUCTIONS)).toBeHidden()
  })
})
