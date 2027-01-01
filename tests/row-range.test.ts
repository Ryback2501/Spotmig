import { describe, expect, it } from 'vitest'

import { rowRange } from '../src/ui/row-range.ts'

const LIST = { scrollTop: 0, visibleHeight: 640, rowHeight: 64, rowCount: 5000 }

describe('rowRange', () => {
  it('has the visible rows and the next 10 at the start', () => {
    expect(rowRange(LIST)).toEqual({ start: 0, end: 20 })
  })

  it('has 10 rows more on each side in the middle', () => {
    expect(rowRange({ ...LIST, scrollTop: 6400 })).toEqual({ start: 90, end: 120 })
  })

  it('counts a row that is only partly visible', () => {
    expect(rowRange({ ...LIST, scrollTop: 6432 })).toEqual({ start: 90, end: 121 })
  })

  it('ends with the last row', () => {
    expect(rowRange({ ...LIST, scrollTop: 319_360 })).toEqual({ start: 4980, end: 5000 })
  })

  it('has every row of a list that is shorter than its visible part', () => {
    expect(rowRange({ ...LIST, rowCount: 5 })).toEqual({ start: 0, end: 5 })
  })

  it.each([
    [-100, { start: 0, end: 20 }],
    [400_000, { start: 4980, end: 5000 }],
  ])('stays inside the list when it is dragged past its edge, to %i', (scrollTop, range) => {
    expect(rowRange({ ...LIST, scrollTop })).toEqual(range)
  })

  it('never has more than 100 rows, with the visible ones in the middle', () => {
    const tallList = { ...LIST, scrollTop: 6400, visibleHeight: 5760 }

    expect(rowRange(tallList)).toEqual({ start: 95, end: 195 })
    expect(rowRange({ ...tallList, visibleHeight: 9600 })).toEqual({ start: 100, end: 200 })
  })
})
