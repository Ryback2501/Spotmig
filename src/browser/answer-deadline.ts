import { NetworkError } from '../spotify/http-client.ts'
import type { PageVisibility } from './page-visibility.ts'

const ANSWER_MILLISECONDS = 30_000
const LAST_MILLISECONDS = 3000

export class AnswerDeadline {
  private readonly pageVisibility: PageVisibility

  constructor(pageVisibility: PageVisibility) {
    this.pageVisibility = pageVisibility
  }

  async answerFrom<Answer>(
    url: string,
    send: (cancellation: AbortSignal) => Promise<Answer>,
  ): Promise<Answer> {
    const abortController = new AbortController()
    const deadline = Date.now() + ANSWER_MILLISECONDS
    let timer: ReturnType<typeof setTimeout> | undefined
    const startLastMilliseconds = (): void => {
      timer = setTimeout(() => {
        abortController.abort()
      }, LAST_MILLISECONDS)
    }
    const startTimer = (): void => {
      clearTimeout(timer)
      const remainingMilliseconds = Math.max(LAST_MILLISECONDS, deadline - Date.now())
      timer = setTimeout(startLastMilliseconds, remainingMilliseconds - LAST_MILLISECONDS)
    }
    startTimer()
    const stopFollowing = this.pageVisibility.onShown(startTimer)
    try {
      const { signal } = abortController
      return await Promise.race([send(signal), failureAfter(signal, url)])
    } finally {
      clearTimeout(timer)
      stopFollowing()
    }
  }
}

function failureAfter(cancellation: AbortSignal, url: string): Promise<never> {
  return new Promise((_resolve, reject) => {
    cancellation.addEventListener('abort', () => {
      const { host } = new URL(url)
      reject(new NetworkError(`no answer came from ${host} in time`))
    })
  })
}
