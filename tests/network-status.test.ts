import { expect, it } from 'vitest'

import { NetworkStatus } from '../src/browser/network-status.ts'

it('tells when the connection is lost and when it is back', () => {
  const connection = { onLine: true }
  const networkEvents = new EventTarget()
  const networkStatus = new NetworkStatus(connection, networkEvents)
  const states = [networkStatus.isOffline()]
  networkStatus.onChange(() => {
    states.push(networkStatus.isOffline())
  })

  connection.onLine = false
  networkEvents.dispatchEvent(new Event('offline'))
  connection.onLine = true
  networkEvents.dispatchEvent(new Event('online'))

  expect(states).toEqual([false, true, false])
})
