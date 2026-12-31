import type { CategoryName } from './source-snapshot.ts'

export interface Selection {
  readonly playlistIds: ReadonlySet<string>
  readonly categoryNames: ReadonlySet<CategoryName>
}
