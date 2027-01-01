import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import { AnswerDeadline } from '../src/browser/answer-deadline.ts'
import { PageVisibility } from '../src/browser/page-visibility.ts'
import { NetworkError } from '../src/spotify/http-client.ts'
import { HideablePage } from './hideable-page.ts'

function pendingRequest() {
  const page = new HideablePage()
  const answerDeadline = new AnswerDeadline(new PageVisibility(page), 30_000)
  const outcomes: unknown[] = []
  const cancellations: AbortSignal[] = []
  let answer: (text: string) => void = () => undefined
  const settled = answerDeadline
    .answerFrom('https://api.spotify.com/v1/me', (cancellation) => {
      cancellations.push(cancellation)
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
    isCanceled: () => cancellations[0]?.aborted,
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

it('waits for the answer while the page stays visible', async () => {
  const { answer, isCanceled, outcomes, page, settled } = pendingRequest()

  await vi.advanceTimersByTimeAsync(25_000)
  expect(outcomes).toEqual([])
  answer('done')
  await settled

  expect(outcomes).toEqual(['done'])
  expect(isCanceled()).toBe(false)
  expect(page.listenerCount).toBe(0)
})

it('gives up 3 seconds after the page is shown again, and cancels the request', async () => {
  const { isCanceled, outcomes, page } = pendingRequest()
  page.hide()
  await vi.advanceTimersByTimeAsync(60_000)
  expect(outcomes).toEqual([])

  page.show()
  await vi.advanceTimersByTimeAsync(2999)
  expect(outcomes).toEqual([])
  await vi.advanceTimersByTimeAsync(1)

  expect(outcomes).toEqual([expect.any(NetworkError)])
  expect(isCanceled()).toBe(true)
  expect(page.listenerCount).toBe(0)
})

it('accepts an answer that comes soon after the page is shown again', async () => {
  const { answer, isCanceled, outcomes, page, settled } = pendingRequest()
  page.hide()
  await vi.advanceTimersByTimeAsync(60_000)
  page.show()
  await vi.advanceTimersByTimeAsync(2000)

  answer('done')
  await settled
  await vi.advanceTimersByTimeAsync(60_000)

  expect(outcomes).toEqual(['done'])
  expect(isCanceled()).toBe(false)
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

it('starts counting again when the page is hidden and shown once more', async () => {
  const { outcomes, page } = pendingRequest()
  page.hide()
  await vi.advanceTimersByTimeAsync(60_000)
  page.show()
  await vi.advanceTimersByTimeAsync(2000)

  page.hide()
  await vi.advanceTimersByTimeAsync(60_000)
  expect(outcomes).toEqual([])
  page.show()
  await vi.advanceTimersByTimeAsync(2999)
  expect(outcomes).toEqual([])
  await vi.advanceTimersByTimeAsync(1)

  expect(outcomes).toEqual([expect.any(NetworkError)])
})
