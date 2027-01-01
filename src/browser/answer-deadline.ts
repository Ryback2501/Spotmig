import { NetworkError } from '../spotify/http-client.ts'
import type { PageVisibility } from './page-visibility.ts'

const ANSWER_MILLISECONDS = 30_000
const LAST_MILLISECONDS = 3000
const LATE_MILLISECONDS = 1000

export class AnswerDeadline {
  private readonly pageVisibility: PageVisibility

  constructor(pageVisibility: PageVisibility) {
    this.pageVisibility = pageVisibility
  }

  async answerFrom<Answer>(
    url: string,
    send: (signal: AbortSignal) => Promise<Answer>,
  ): Promise<Answer> {
    const abortController = new AbortController()
    const deadline = Date.now() + ANSWER_MILLISECONDS
    let timer: ReturnType<typeof setTimeout> | undefined
    const giveUp = (): void => {
      abortController.abort()
    }
    const startTimer = (onLate: () => void): void => {
      clearTimeout(timer)
      const milliseconds = remainingMilliseconds(deadline)
      const lateTime = Date.now() + milliseconds + LATE_MILLISECONDS
      timer = setTimeout(() => {
        const end = Date.now() > lateTime ? onLate : giveUp
        end()
      }, milliseconds)
    }
    const startTimers = (): void => {
      startTimer(() => {
        startTimer(giveUp)
      })
    }
    startTimers()
    const stopFollowing = this.pageVisibility.onShown(startTimers)
    try {
      const { signal } = abortController
      return await Promise.race([send(signal), failureAfter(signal, url)])
    } finally {
      clearTimeout(timer)
      stopFollowing()
    }
  }
}

function remainingMilliseconds(deadline: number): number {
  const milliseconds = deadline - Date.now()
  return Math.min(ANSWER_MILLISECONDS, Math.max(LAST_MILLISECONDS, milliseconds))
}

function failureAfter(signal: AbortSignal, url: string): Promise<never> {
  return new Promise((_resolve, reject) => {
    signal.addEventListener('abort', () => {
      const { host } = new URL(url)
      reject(new NetworkError(`no answer came from ${host} in time`))
    })
  })
}
