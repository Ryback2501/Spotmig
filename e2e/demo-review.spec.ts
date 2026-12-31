import { expect, test } from '@playwright/test'

import { simulationReport } from '../scripts/sim/simulation.ts'
import { button, currentStep } from './demo-parts.ts'
import { languageButton } from './page-parts.ts'
import {
  choice,
  likedOrder,
  openReview,
  planTotal,
  skippedRows,
  START_BUTTON,
  SUGGESTION_BUTTON,
} from './review-parts.ts'

const WITHOUT_LIKED_SONGS = 'playlists,albums,artists,followed,podcasts,episodes,audiobooks'

test('everything is chosen at first, with its counts and what will be skipped', async ({
  page,
}) => {
  await openReview(page)

  await expect(page.getByRole('checkbox')).toHaveCount(11)
  await expect(page.getByRole('checkbox', { checked: true })).toHaveCount(11)
  await expect(planTotal(page)).toContainText('498 items: 495 to migrate, 3 skipped')
  await expect(choice(page, 'My playlists')).toHaveAccessibleName(/267 items/)
  await expect(choice(page, 'Road trip')).toHaveAccessibleName(
    /250 items · 248 to migrate · 2 skipped/,
  )
  await expect(choice(page, 'Followed playlists')).toHaveAccessibleName(
    /2 items · 2 to migrate · 0 skipped/,
  )
  await expect(skippedRows(page)).toHaveCount(3)
  await expect(skippedRows(page).nth(0)).toContainText('Kitchen Recording')
  await expect(skippedRows(page).nth(0)).toContainText('Road trip · position 121')
  await expect(skippedRows(page).nth(0)).toContainText('Local file')
  await expect(skippedRows(page).nth(1)).toContainText('Item with no name')
  await expect(skippedRows(page).nth(1)).toContainText('Road trip · position 201')
  await expect(skippedRows(page).nth(1)).toContainText('no longer available')
  await expect(skippedRows(page).nth(2)).toContainText('Item with no name')
  await expect(skippedRows(page).nth(2)).toContainText('Liked Songs · position 31')
  await expect(skippedRows(page).nth(2)).toContainText('no longer available')
})

test('each order of Liked Songs shows its requests, and the total follows it', async ({ page }) => {
  await openReview(page)

  await expect(likedOrder(page, 'Fast')).toBeChecked()
  await expect(likedOrder(page, 'Fast')).toHaveAccessibleName(/26 requests/)
  await expect(likedOrder(page, 'Exact order')).toHaveAccessibleName(/142 requests/)
  await expect(planTotal(page)).toContainText('26 requests')
  await likedOrder(page, 'Exact order').check()

  await expect(planTotal(page)).toContainText('142 requests')
})

test('leaving out Liked Songs changes the totals as in the simulator', async ({ page }) => {
  await openReview(page)

  await choice(page, 'Liked Songs').uncheck()

  await expect(planTotal(page)).toContainText('378 items: 376 to migrate, 2 skipped')
  await expect(planTotal(page)).toContainText('23 requests')
  await expect(skippedRows(page)).toHaveCount(2)
  const plan = await simulationReport(['plan', '--select', WITHOUT_LIKED_SONGS])
  expect(plan).toContain('378 items (267 playlist entries), 376 migratable, 2 skipped')
  expect(plan).toContain('Estimated requests: Fast 23')
})

test('the suggestion chooses only the smallest playlist', async ({ page }) => {
  await openReview(page)
  await expect(page.getByText('“Short list”')).toBeVisible()

  await button(page, SUGGESTION_BUTTON).click()

  await expect(planTotal(page)).toContainText('5 items: 5 to migrate, 0 skipped')
  await expect(planTotal(page)).toContainText('3 requests')
  await expect(page.getByRole('checkbox', { checked: true })).toHaveCount(1)
  await expect(choice(page, 'Short list')).toBeChecked()
  await expect(choice(page, 'My playlists')).toHaveJSProperty('indeterminate', true)
})

test('all my playlists are chosen and left out together', async ({ page }) => {
  await openReview(page)
  const allPlaylists = choice(page, 'My playlists')

  await allPlaylists.uncheck()
  await expect(choice(page, 'Road trip')).not.toBeChecked()
  await expect(choice(page, 'Focus')).not.toBeChecked()
  await expect(planTotal(page)).toContainText('231 items')
  await choice(page, 'Focus').check()
  await expect(allPlaylists).toHaveJSProperty('indeterminate', true)
  await allPlaylists.click()

  await expect(choice(page, 'Road trip')).toBeChecked()
  await expect(planTotal(page)).toContainText('498 items')
})

test('a playlist that kept changing is listed as skipped', async ({ page }) => {
  await openReview(page, './?demo&problem=changing')

  await expect(skippedRows(page)).toHaveCount(4)
  await expect(skippedRows(page).filter({ hasText: 'Focus' })).toContainText('kept changing')
  await expect(planTotal(page)).toContainText('486 items: 483 to migrate, 3 skipped')
})

test('a category that Spotify refused to read cannot be chosen', async ({ page }) => {
  await openReview(page, './?demo&problem=unavailable')

  await expect(choice(page, 'Podcasts')).toBeDisabled()
  await expect(choice(page, 'Podcasts')).not.toBeChecked()
  await expect(choice(page, 'Podcasts')).toHaveAccessibleName(/Unavailable/)
  await expect(planTotal(page)).toContainText('493 items: 490 to migrate, 3 skipped')
})

test('with nothing chosen, the migration cannot start and the page says why', async ({ page }) => {
  await openReview(page)
  await button(page, SUGGESTION_BUTTON).click()
  await expect(button(page, START_BUTTON)).toBeEnabled()

  await choice(page, 'Short list').uncheck()

  await expect(button(page, START_BUTTON)).toBeDisabled()
  await expect(planTotal(page)).toContainText('There is nothing to migrate')
  await choice(page, 'Albums').check()
  await expect(planTotal(page)).not.toContainText('There is nothing to migrate')
  await button(page, START_BUTTON).click()
  await expect(currentStep(page)).toHaveText(['Migrate'])
})

test('another language keeps the choices and translates the reasons', async ({ page }) => {
  await openReview(page)
  await choice(page, 'Albums').uncheck()
  await likedOrder(page, 'Exact order').check()

  await languageButton(page, 'Español').click()

  await expect(choice(page, 'Álbumes')).not.toBeChecked()
  await expect(choice(page, 'Canciones que te gustan')).toBeChecked()
  await expect(likedOrder(page, 'Orden exacto')).toBeChecked()
  await expect(planTotal(page)).toContainText('468 elementos')
  const rows = page.getByRole('list', { name: 'Lo que se omitirá' }).getByRole('listitem')
  await expect(rows.nth(0)).toContainText('Road trip · posición 121')
  await expect(rows.nth(0)).toContainText('Archivo local')
})
