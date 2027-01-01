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

it('gives up 3 seconds after the page is shown again when the time ran out meanwhile', async () => {
  const { isCanceled, outcomes, page } = pendingRequest()
  page.hide()
  sleepWithStoppedTimers(60_000)

  page.show()
  await vi.advanceTimersByTimeAsync(2999)
  expect(outcomes).toEqual([])
  await vi.advanceTimersByTimeAsync(1)

  expect(outcomes).toEqual([expect.any(NetworkError)])
  expect(isCanceled()).toBe(true)
})

it('keeps those 3 seconds when the late timers run before the page is shown', async () => {
  const { answer, outcomes, page, settled } = pendingRequest()
  page.hide()
  sleepWithStoppedTimers(60_000)
  await vi.advanceTimersToNextTimerAsync()
  expect(outcomes).toEqual([])

  page.show()
  await vi.advanceTimersByTimeAsync(2999)
  answer('done')
  await settled

  expect(outcomes).toEqual(['done'])
})

it('gives a request its usual 30 seconds when the page was hidden only for a moment', async () => {
  const { outcomes, page } = pendingRequest()
  await vi.advanceTimersByTimeAsync(500)
  page.hide()
  await vi.advanceTimersByTimeAsync(500)

  page.show()
  await vi.advanceTimersByTimeAsync(28_999)
  expect(outcomes).toEqual([])
  await vi.advanceTimersByTimeAsync(1)

  expect(outcomes).toEqual([expect.any(NetworkError)])
})

it('starts the 3 seconds again when the page is hidden and shown once more', async () => {
  const { outcomes, page } = pendingRequest()
  page.hide()
  sleepWithStoppedTimers(60_000)
  page.show()
  await vi.advanceTimersByTimeAsync(2000)

  page.hide()
  page.show()
  await vi.advanceTimersByTimeAsync(2999)
  expect(outcomes).toEqual([])
  await vi.advanceTimersByTimeAsync(1)

  expect(outcomes).toEqual([expect.any(NetworkError)])
})

it('keeps those 3 seconds when the page was stopped just before the time ran out', async () => {
  const { answer, outcomes, page, settled } = pendingRequest()
  await vi.advanceTimersByTimeAsync(28_000)
  page.hide()
  sleepWithStoppedTimers(60_000)
  await vi.advanceTimersToNextTimerAsync()
  expect(outcomes).toEqual([])

  page.show()
  await vi.advanceTimersByTimeAsync(2999)
  answer('done')
  await settled

  expect(outcomes).toEqual(['done'])
})

it('gives up while the page is hidden, even when every timer runs late', async () => {
  const { outcomes, page } = pendingRequest()
  page.hide()
  sleepWithStoppedTimers(60_000)
  await vi.advanceTimersToNextTimerAsync()
  expect(outcomes).toEqual([])

  sleepWithStoppedTimers(60_000)
  await vi.advanceTimersToNextTimerAsync()

  expect(outcomes).toEqual([expect.any(NetworkError)])
})

it('never waits more than 30 seconds again when the clock was set back', async () => {
  const { outcomes, page } = pendingRequest()
  page.hide()
  vi.setSystemTime(Date.now() - 600_000)

  page.show()
  await vi.advanceTimersByTimeAsync(29_999)
  expect(outcomes).toEqual([])
  await vi.advanceTimersByTimeAsync(1)

  expect(outcomes).toEqual([expect.any(NetworkError)])
})
