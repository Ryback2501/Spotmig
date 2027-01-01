import { expect, it } from 'vitest'

import { StoragePersistence } from '../src/browser/storage-persistence.ts'

const notAllowed = (): Promise<boolean> => Promise.reject(new TypeError('not allowed'))

it.each([
  ['agrees', true, 'granted'],
  ['refuses', false, 'refused'],
] as const)('passes on the answer when the browser %s', async (_case, hasAgreed, answer) => {
  const storagePersistence = new StoragePersistence({
    persisted: () => Promise.resolve(false),
    persist: () => Promise.resolve(hasAgreed),
  })

  expect(await storagePersistence.request()).toBe(answer)
})

it.each([
  ['already keeps the data', true],
  ['does not keep the data yet', false],
])('tells that the browser %s', async (_case, isKept) => {
  const storagePersistence = new StoragePersistence({
    persisted: () => Promise.resolve(isKept),
    persist: notAllowed,
  })

  expect(await storagePersistence.isGranted()).toBe(isKept)
})

it.each([
  ['has no way to be asked', null],
  ['fails when it is asked', { persisted: notAllowed, persist: notAllowed }],
])('takes it as a refusal when the browser %s', async (_case, storageKeeper) => {
  const storagePersistence = new StoragePersistence(storageKeeper)

  expect(await storagePersistence.isGranted()).toBe(false)
  expect(await storagePersistence.request()).toBe('refused')
})
