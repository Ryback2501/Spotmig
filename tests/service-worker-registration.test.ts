import { afterEach, expect, it, vi } from 'vitest'

import { registerServiceWorker } from '../src/browser/service-worker-registration.ts'

afterEach(() => {
  vi.restoreAllMocks()
})

it('only reports it when the browser refuses a service worker', async () => {
  const warn = vi.spyOn(console, 'warn').mockReturnValue(undefined)
  const refusal = new DOMException('not allowed', 'SecurityError')

  await registerServiceWorker({ register: () => Promise.reject(refusal) })

  expect(warn).toHaveBeenCalledWith('The app will not open without a connection:', refusal)
})
