const MAXIMUM_ROW_COUNT = 100
const NEARBY_ROW_COUNT = 10

interface ListView {
  readonly scrollTop: number
  readonly visibleHeight: number
  readonly rowHeight: number
  readonly rowCount: number
}

export interface RowRange {
  readonly start: number
  readonly end: number
}

export function rowRange({ scrollTop, visibleHeight, rowHeight, rowCount }: ListView): RowRange {
  const lastScrollTop = Math.max(0, rowCount * rowHeight - visibleHeight)
  const visibleTop = Math.min(Math.max(0, scrollTop), lastScrollTop)
  const firstVisible = Math.floor(visibleTop / rowHeight)
  const visibleEnd = Math.ceil((visibleTop + visibleHeight) / rowHeight)
  const spareCount = Math.floor((MAXIMUM_ROW_COUNT - (visibleEnd - firstVisible)) / 2)
  const nearbyCount = Math.min(NEARBY_ROW_COUNT, Math.max(0, spareCount))
  const start = Math.max(0, firstVisible - nearbyCount)
  return { start, end: Math.min(rowCount, visibleEnd + nearbyCount, start + MAXIMUM_ROW_COUNT) }
}
