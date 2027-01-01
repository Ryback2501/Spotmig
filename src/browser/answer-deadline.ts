import { NetworkError } from '../spotify/http-client.ts'
import type { PageVisibility } from './page-visibility.ts'

const MILLISECONDS_AFTER_SHOWN = 3000
const MILLISECONDS_AFTER_SENT = 10_000

export class AnswerDeadline {
  private readonly pageVisibility: PageVisibility

  constructor(pageVisibility: PageVisibility) {
    this.pageVisibility = pageVisibility
  }

  async answerOf<Answer>(send: (cancellation: AbortSignal) => Promise<Answer>): Promise<Answer> {
    const abortController = new AbortController()
    const earliestDeadline = Date.now() + MILLISECONDS_AFTER_SENT
    let timer: ReturnType<typeof setTimeout> | undefined
    const stopFollowing = this.pageVisibility.follow({
      pageHidden: () => {
        clearTimeout(timer)
      },
      pageShown: () => {
        clearTimeout(timer)
        const delay = Math.max(MILLISECONDS_AFTER_SHOWN, earliestDeadline - Date.now())
        timer = setTimeout(() => {
          abortController.abort()
        }, delay)
      },
    })
    try {
      const { signal } = abortController
      return await Promise.race([send(signal), failureAfter(signal)])
    } finally {
      clearTimeout(timer)
      stopFollowing()
    }
  }
}

function failureAfter(cancellation: AbortSignal): Promise<never> {
  return new Promise((_resolve, reject) => {
    cancellation.addEventListener('abort', () => {
      reject(new NetworkError('no answer came after the page was shown again'))
    })
  })
}
