import { expect, it } from 'vitest'

import { demoAccount } from '../src/fake/demo-account.ts'

it('gives the demo playlists their flags, descriptions and owners, in listing order', () => {
  const { userId, playlists } = demoAccount()

  expect(userId).toBe('source')
  expect(playlists).toMatchObject([
    { name: 'Road trip', public: true, collaborative: false, owner: { id: 'source' } },
    { name: 'Short list', public: true, description: '', owner: { id: 'source' } },
    {
      name: 'Focus',
      public: false,
      collaborative: true,
      description: 'Rock &amp; roll',
      owner: { id: 'source' },
    },
    { name: "Friends' mix", owner: { id: 'friend' } },
    { name: 'Team jams', collaborative: true, owner: { id: 'teammate' } },
  ])
})
