import { expect, it } from 'vitest'

import { ScreenWakeLock } from '../src/browser/screen-wake-lock.ts'

function recordedScreen(): { readonly changes: string[]; readonly screenWakeLock: ScreenWakeLock } {
  const changes: string[] = []
  const release = (): Promise<void> => {
    changes.push('let go')
    return Promise.resolve()
  }
  const request = (): Promise<{ release(): Promise<void> }> => {
    changes.push('kept on')
    return Promise.resolve({ release })
  }
  return { changes, screenWakeLock: new ScreenWakeLock({ request }) }
}

it('keeps the screen on until the work ends, and gives its result', async () => {
  const { changes, screenWakeLock } = recordedScreen()
  let endWork: (result: string) => void = () => undefined
  const work = new Promise<string>((resolve) => {
    endWork = resolve
  })

  const kept = screenWakeLock.keepDuring(work)
  await Promise.resolve()
  expect(changes).toEqual(['kept on'])
  endWork('paused')

  expect(await kept).toBe('paused')
  expect(changes).toEqual(['kept on', 'let go'])
})

it('lets the screen go when the work fails', async () => {
  const { changes, screenWakeLock } = recordedScreen()

  const kept = screenWakeLock.keepDuring(Promise.reject(new Error('the work failed')))

  await expect(kept).rejects.toThrow('the work failed')
  expect(changes).toEqual(['kept on', 'let go'])
})

it.each([
  ['cannot keep the screen on', null],
  ['refuses to keep it on', { request: () => Promise.reject(new Error('not allowed')) }],
])('does the work normally when the browser %s', async (_case, wakeLock) => {
  const screenWakeLock = new ScreenWakeLock(wakeLock)

  expect(await screenWakeLock.keepDuring(Promise.resolve('finished'))).toBe('finished')
})
