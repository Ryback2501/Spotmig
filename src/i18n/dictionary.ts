import type { ENGLISH } from './english.ts'

export type TextKey = keyof typeof ENGLISH

export type CountKey =
  | 'count.items'
  | 'count.migratable'
  | 'count.migrated'
  | 'count.skipped'
  | 'count.failed'
  | 'count.requests'

export type Dictionary = Readonly<Record<TextKey, string>>
