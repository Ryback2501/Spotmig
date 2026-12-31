import { CHECKED_CATEGORY_NAMES } from '../../src/engine/library-check.ts'
import type { LikedOrder } from '../../src/engine/library-migration.ts'
import type { PlannedCategory } from '../../src/engine/migration-plan.ts'
import { migratableEntries } from '../../src/engine/snapshot-entries.ts'

export const LIBRARY_OPTIONS = {
  'liked-order': { type: 'string', default: 'fast' },
  'not-in-destination': { type: 'string' },
} as const

export function likedOrderFrom(text: string): LikedOrder {
  if (text !== 'fast' && text !== 'exact') {
    throw new Error(`--liked-order needs fast or exact, not "${text}"`)
  }
  return text
}

export function unsavedUrisFrom(
  text: string,
  categories: readonly PlannedCategory[],
): readonly string[] {
  const [, givenName = '', digits = ''] = /^(.+):(\d+)$/.exec(text) ?? []
  const checkedNames = [...CHECKED_CATEGORY_NAMES]
  const categoryName = checkedNames.find((name) => name === givenName)
  const unsavedCount = Number(digits)
  if (categoryName === undefined || unsavedCount < 1) {
    const expected = `<${checkedNames.join('|')}>:<number from 1>`
    throw new Error(`--not-in-destination needs ${expected}, not "${text}"`)
  }
  const category = categories.find(({ name }) => name === categoryName)
  if (category === undefined || category.status === 'unavailable') {
    throw new Error(`--not-in-destination: this command does not save ${categoryName}`)
  }
  const uris = migratableEntries(category.entries).map(({ item }) => item.uri)
  if (unsavedCount > uris.length) {
    throw new Error(
      `--not-in-destination: only ${uris.length} ${categoryName} are saved, not ${unsavedCount}`,
    )
  }
  return uris.slice(0, unsavedCount)
}
