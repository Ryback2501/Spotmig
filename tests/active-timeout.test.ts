import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import { withActiveTimeout } from '../src/browser/active-timeout.ts'

function pendingRequest() {
  const outcomes: unknown[] = []
  let answer: (text: string) => void = () => undefined
  const settled = withActiveTimeout(
    (signal) =>
      new Promise<string>((resolve, reject) => {
        answer = resolve
        signal.addEventListener('abort', () => {
          reject(signal.reason)
        })
      }),
  ).then(
    (text) => outcomes.push(text),
    (error: unknown) => outcomes.push(error),
  )
  return {
    outcomes,
    settled,
    answer: (text: string) => {
      answer(text)
    },
  }
}

const TIMEOUT = expect.objectContaining({ name: 'TimeoutError' })

beforeEach(() => {
  vi.useFakeTimers()
})

afterEach(() => {
  vi.useRealTimers()
})

function sleepWithStoppedTimers(milliseconds: number): void {
  vi.setSystemTime(Date.now() + milliseconds)
}

it('gives the answer, and stops counting', async () => {
  const { answer, outcomes, settled } = pendingRequest()
  await vi.advanceTimersByTimeAsync(25_000)
  expect(outcomes).toEqual([])

  answer('done')
  await settled

  expect(outcomes).toEqual(['done'])
  expect(vi.getTimerCount()).toBe(0)
})

it('cancels the request 30 seconds after the sending, and stops counting', async () => {
  const { outcomes } = pendingRequest()

  await vi.advanceTimersByTimeAsync(29_999)
  expect(outcomes).toEqual([])
  await vi.advanceTimersByTimeAsync(1)

  expect(outcomes).toEqual([TIMEOUT])
  expect(vi.getTimerCount()).toBe(0)
})

it('gives a request that was sent just before the phone stopped the app its time', async () => {
  const { answer, outcomes, settled } = pendingRequest()
  sleepWithStoppedTimers(60_000)

  await vi.advanceTimersByTimeAsync(24_999)
  expect(outcomes).toEqual([])
  answer('done')
  await settled

  expect(outcomes).toEqual(['done'])
})

it('gives up in 30 seconds after the phone stopped the app when the answer was lost', async () => {
  const { outcomes } = pendingRequest()
  sleepWithStoppedTimers(60_000)

  await vi.advanceTimersByTimeAsync(30_000)

  expect(outcomes).toEqual([TIMEOUT])
})

it('does not count the time of several stops', async () => {
  const { outcomes } = pendingRequest()
  sleepWithStoppedTimers(60_000)
  await vi.advanceTimersToNextTimerAsync()
  sleepWithStoppedTimers(60_000)
  await vi.advanceTimersToNextTimerAsync()

  expect(outcomes).toEqual([])
})

it('never waits more than 30 seconds when the clock was set back', async () => {
  const { outcomes } = pendingRequest()
  vi.setSystemTime(Date.now() - 600_000)

  await vi.advanceTimersByTimeAsync(30_000)

  expect(outcomes).toEqual([TIMEOUT])
})
