import type { CategoryName } from './source-snapshot.ts'

export const CHECKED_CATEGORY_NAMES: ReadonlySet<CategoryName> = new Set([
  'podcasts',
  'episodes',
  'audiobooks',
])

export function savedAnswers(body: unknown, itemCount: number): readonly boolean[] {
  const answers: readonly unknown[] = Array.isArray(body) ? body : []
  const booleans = answers.filter((answer) => typeof answer === 'boolean')
  if (answers.length !== itemCount || booleans.length !== itemCount) {
    throw new Error(`the library check of ${itemCount} items did not get one yes or no for each`)
  }
  return booleans
}
