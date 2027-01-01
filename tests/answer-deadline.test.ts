import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import { AnswerDeadline } from '../src/browser/answer-deadline.ts'
import { PageVisibility } from '../src/browser/page-visibility.ts'
import { NetworkError } from '../src/spotify/http-client.ts'
import { HideablePage } from './hideable-page.ts'

function pendingRequest() {
  const page = new HideablePage()
  const answerDeadline = new AnswerDeadline(new PageVisibility(page))
  const outcomes: unknown[] = []
  const signals: AbortSignal[] = []
  let answer: (text: string) => void = () => undefined
  const settled = answerDeadline
    .answerFrom('https://api.spotify.com/v1/me', (signal) => {
      signals.push(signal)
      return new Promise<string>((resolve) => {
        answer = resolve
      })
    })
    .then(
      (text) => outcomes.push(text),
      (error: unknown) => outcomes.push(error),
    )
  return {
    page,
    outcomes,
    settled,
    isCanceled: () => signals[0]?.aborted,
    answer: (text: string) => {
      answer(text)
    },
  }
}

beforeEach(() => {
  vi.useFakeTimers()
})

afterEach(() => {
  vi.useRealTimers()
})

function sleepWithStoppedTimers(milliseconds: number): void {
  vi.setSystemTime(Date.now() + milliseconds)
}

it('gives the answer, and then follows the page no more', async () => {
  const { answer, isCanceled, outcomes, page, settled } = pendingRequest()
  await vi.advanceTimersByTimeAsync(25_000)
  expect(outcomes).toEqual([])

  answer('done')
  await settled
  await vi.advanceTimersByTimeAsync(60_000)

  expect(outcomes).toEqual(['done'])
  expect(isCanceled()).toBe(false)
  expect(page.listenerCount).toBe(0)
})

it('gives up 30 seconds after the sending, and cancels the request', async () => {
  const { isCanceled, outcomes, page } = pendingRequest()

  await vi.advanceTimersByTimeAsync(29_999)
  expect(outcomes).toEqual([])
  await vi.advanceTimersByTimeAsync(1)

  expect(outcomes).toEqual([expect.any(NetworkError)])
  expect(isCanceled()).toBe(true)
  expect(page.listenerCount).toBe(0)
})

it('gives a request that was sent just before the phone stopped the app its time', async () => {
  const { answer, outcomes, page, settled } = pendingRequest()
  page.hide()
  sleepWithStoppedTimers(60_000)

  page.show()
  await vi.advanceTimersByTimeAsync(24_999)
  expect(outcomes).toEqual([])
  answer('done')
  await settled

  expect(outcomes).toEqual(['done'])
})

it('gives up in 30 seconds after the phone stopped the app when the answer was lost', async () => {
  const { outcomes, page } = pendingRequest()
  page.hide()
  sleepWithStoppedTimers(60_000)

  page.show()
  await vi.advanceTimersByTimeAsync(30_000)

  expect(outcomes).toEqual([expect.any(NetworkError)])
})

it('does not count the time of several stops', async () => {
  const { outcomes, page } = pendingRequest()
  page.hide()
  sleepWithStoppedTimers(60_000)
  await vi.advanceTimersToNextTimerAsync()
  sleepWithStoppedTimers(60_000)
  await vi.advanceTimersToNextTimerAsync()

  page.show()

  expect(outcomes).toEqual([])
})

it('never waits more than 30 seconds when the clock was set back', async () => {
  const { outcomes, page } = pendingRequest()
  page.hide()
  vi.setSystemTime(Date.now() - 600_000)

  page.show()
  await vi.advanceTimersByTimeAsync(30_000)

  expect(outcomes).toEqual([expect.any(NetworkError)])
})
