import type { ENGLISH } from './english.ts'

export type TextKey = keyof typeof ENGLISH

export type Dictionary = Readonly<Record<TextKey, string>>
