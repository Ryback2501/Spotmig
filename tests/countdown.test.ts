import { expect, it } from 'vitest'

import { countdownText } from '../src/ui/countdown.ts'

it.each([
  [30_000, '0:30'],
  [29_001, '0:30'],
  [29_000, '0:29'],
  [1, '0:01'],
  [0, '0:00'],
  [-500, '0:00'],
  [60_000, '1:00'],
  [3_599_001, '1:00:00'],
  [3_725_000, '1:02:05'],
  [86_400_000, '24:00:00'],
])('writes %i ms as %s', (milliseconds, text) => {
  expect(countdownText(milliseconds)).toBe(text)
})
