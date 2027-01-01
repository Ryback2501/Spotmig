import { expect, it } from 'vitest'

import { jsonFileName } from '../src/engine/json-file.ts'

it.each([
  ['report', 'spotmig-report-2027-01-05.json'],
  ['snapshot', 'spotmig-snapshot-2027-01-05.json'],
] as const)('names the file of the %s with the day of the user', (content, fileName) => {
  expect(jsonFileName(content, new Date(2027, 0, 5, 23, 59))).toBe(fileName)
})
