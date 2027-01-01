const TICK_MILLISECONDS = 5000
const TICK_COUNT = 6

export async function withActiveTimeout<Answer>(
  send: (signal: AbortSignal) => Promise<Answer>,
): Promise<Answer> {
  const abortController = new AbortController()
  let remainingTicks = TICK_COUNT
  const interval = setInterval(() => {
    remainingTicks -= 1
    if (remainingTicks === 0) {
      abortController.abort(new DOMException('the time ran out', 'TimeoutError'))
    }
  }, TICK_MILLISECONDS)
  try {
    return await send(abortController.signal)
  } finally {
    clearInterval(interval)
  }
}
