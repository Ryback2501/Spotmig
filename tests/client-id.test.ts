import { expect, it } from 'vitest'

import { clientIdEntry } from '../src/spotify/client-id.ts'

const CLIENT_ID = '0123456789abcdef0123456789abcdef'

it.each([CLIENT_ID, `  ${CLIENT_ID}\t`, `\u00a0${CLIENT_ID}\n`])(
  'accepts %j, without the spaces around it',
  (text) => {
    expect(clientIdEntry(text)).toEqual({ status: 'valid', clientId: CLIENT_ID })
  },
)

it.each(['', '   '])('says that %j is empty', (text) => {
  expect(clientIdEntry(text)).toEqual({ status: 'empty' })
})

it.each([
  'abc',
  CLIENT_ID.slice(1),
  `${CLIENT_ID}0`,
  CLIENT_ID.toUpperCase(),
  CLIENT_ID.replace('f', 'g'),
  CLIENT_ID.replace('f', ' '),
  `${CLIENT_ID}\n${CLIENT_ID}`,
])('refuses %j', (text) => {
  expect(clientIdEntry(text)).toEqual({ status: 'invalid' })
})
