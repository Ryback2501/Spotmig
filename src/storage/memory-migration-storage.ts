import type { CategoryResult } from '../engine/category-result.ts'
import type { MigrationStorage } from '../engine/migration-storage.ts'
import type { PlaylistVerification } from '../engine/playlist-verification.ts'
import type { CategoryName } from '../engine/source-snapshot.ts'

export class MemoryMigrationStorage implements MigrationStorage {
  private savedExistingPlaylistIds: readonly string[] | null = null
  private readonly destinationPlaylistIds = new Map<string, string>()
  private readonly verifications = new Map<string, PlaylistVerification>()
  private readonly processedIds = new Set<string>()
  private readonly categoryResults = new Map<CategoryName, CategoryResult>()

  existingPlaylistIds(): Promise<readonly string[] | null> {
    return Promise.resolve(structuredClone(this.savedExistingPlaylistIds))
  }

  saveExistingPlaylistIds(playlistIds: readonly string[]): Promise<void> {
    this.savedExistingPlaylistIds = structuredClone(playlistIds)
    return Promise.resolve()
  }

  destinationPlaylistId(sourcePlaylistId: string): Promise<string | null> {
    return Promise.resolve(this.destinationPlaylistIds.get(sourcePlaylistId) ?? null)
  }

  saveDestinationPlaylistId(
    sourcePlaylistId: string,
    destinationPlaylistId: string,
  ): Promise<void> {
    this.destinationPlaylistIds.set(sourcePlaylistId, destinationPlaylistId)
    return Promise.resolve()
  }

  playlistVerification(sourcePlaylistId: string): Promise<PlaylistVerification | null> {
    return Promise.resolve(structuredClone(this.verifications.get(sourcePlaylistId) ?? null))
  }

  savePlaylistVerification(
    sourcePlaylistId: string,
    verification: PlaylistVerification,
  ): Promise<void> {
    this.verifications.set(sourcePlaylistId, structuredClone(verification))
    return Promise.resolve()
  }

  processedPlaylistIds(): Promise<readonly string[]> {
    return Promise.resolve([...this.processedIds])
  }

  markPlaylistProcessed(sourcePlaylistId: string): Promise<void> {
    this.processedIds.add(sourcePlaylistId)
    return Promise.resolve()
  }

  categoryResult(category: CategoryName): Promise<CategoryResult | null> {
    return Promise.resolve(structuredClone(this.categoryResults.get(category) ?? null))
  }

  saveCategoryResult(category: CategoryName, result: CategoryResult): Promise<void> {
    this.categoryResults.set(category, structuredClone(result))
    return Promise.resolve()
  }
}
