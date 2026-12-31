export function batchesOf<Value>(
  values: readonly Value[],
  batchSize: number,
): readonly (readonly Value[])[] {
  const batchCount = Math.ceil(values.length / batchSize)
  return Array.from({ length: batchCount }, (_, index) =>
    values.slice(index * batchSize, (index + 1) * batchSize),
  )
}
