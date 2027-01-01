import { describe, expect, it } from 'vitest'

import { linesOf } from './printed-lines.ts'

describe('sim resume-older-jobs', () => {
  it('finishes the saved job of each version as an uninterrupted run does', async () => {
    expect(await linesOf('resume-older-jobs')).toEqual(['Version 1: equals the uninterrupted run'])
  })

  it('refuses an option', async () => {
    await expect(linesOf('resume-older-jobs', '--store', 'memory')).rejects.toThrow('--store')
  })
})
