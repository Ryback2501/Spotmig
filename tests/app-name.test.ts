import { describe, expect, it } from 'vitest'

import { APP_NAME } from '../src/app-name.ts'

describe('APP_NAME', () => {
  it('is the name shown in the page heading', () => {
    expect(APP_NAME).toBe('Spotmig')
  })
})
