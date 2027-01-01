export class StorageError extends Error {
  override readonly name = 'StorageError'

  constructor(cause: unknown) {
    super(cause instanceof Error ? cause.message : String(cause), { cause })
  }
}
