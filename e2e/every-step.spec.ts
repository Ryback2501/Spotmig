import { join } from 'node:path'

import { expect, type Page, test } from '@playwright/test'

import { accessibilityProblems, keyboardProblems } from './accessibility-parts.ts'
import { layoutProblems } from './layout-parts.ts'
import { languageButton } from './page-parts.ts'
import { openReview } from './review-parts.ts'
import { STEPS } from './step-parts.ts'

const SCREENS = [
  { width: 320, height: 640 },
  { width: 390, height: 844 },
  { width: 768, height: 1024 },
  { width: 1440, height: 900 },
]
const LANGUAGES = [
  { language: 'English', openText: 'Look inside Road trip' },
  { language: 'Español', openText: 'Ver qué hay en Road trip' },
] as const

test.setTimeout(60_000)

async function takePictures(page: Page, pictureName: string): Promise<void> {
  const { name, outputDir } = test.info().project
  const isDialogOpen = await page.getByRole('dialog').isVisible()
  for (const screen of SCREENS) {
    await page.setViewportSize(screen)
    const fileName = `${pictureName}-${screen.width}.png`
    await page.screenshot({
      path: join(outputDir, 'pictures', name, fileName),
      fullPage: !isDialogOpen,
    })
  }
}

async function screenProblems(page: Page): Promise<readonly string[]> {
  const problems: string[] = []
  for (const screen of SCREENS) {
    await page.setViewportSize(screen)
    problems.push(...(await layoutProblems(page)))
  }
  return [...problems, ...(await accessibilityProblems(page)), ...(await keyboardProblems(page))]
}

for (const { language, openText } of LANGUAGES) {
  for (const { name, open } of STEPS) {
    test(`step ${name} in ${language} fits four widths and can be used by everyone`, async ({
      page,
    }) => {
      await open(page)
      await languageButton(page, language).click()

      await takePictures(page, `${language}/${name}`)

      expect(await screenProblems(page)).toEqual([])
    })
  }

  test(`an opened list in ${language} fits four widths and can be used by everyone`, async ({
    page,
  }) => {
    await openReview(page)
    await languageButton(page, language).click()
    await page.getByRole('button', { name: openText }).click()
    await expect(page.getByRole('dialog')).toBeVisible()

    await takePictures(page, `${language}/4-review-list`)

    expect(await screenProblems(page)).toEqual([])
  })
}
