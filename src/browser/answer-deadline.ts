import { NetworkError } from '../spotify/http-client.ts'
import type { PageVisibility } from './page-visibility.ts'

const SHORTEST_DELAY_MILLISECONDS = 3000

export class AnswerDeadline {
  private readonly pageVisibility: PageVisibility
  private readonly answerMilliseconds: number

  constructor(pageVisibility: PageVisibility, answerMilliseconds: number) {
    this.pageVisibility = pageVisibility
    this.answerMilliseconds = answerMilliseconds
  }

  async answerFrom<Answer>(
    url: string,
    send: (cancellation: AbortSignal) => Promise<Answer>,
  ): Promise<Answer> {
    const abortController = new AbortController()
    const deadline = Date.now() + this.answerMilliseconds
    let timer: ReturnType<typeof setTimeout> | undefined
    const stopFollowing = this.pageVisibility.follow({
      pageHidden: () => {
        clearTimeout(timer)
      },
      pageShown: () => {
        clearTimeout(timer)
        timer = setTimeout(
          () => {
            abortController.abort()
          },
          Math.max(SHORTEST_DELAY_MILLISECONDS, deadline - Date.now()),
        )
      },
    })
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
      reject(new NetworkError(`no answer from ${host} after the page was shown again`))
    })
  })
}
