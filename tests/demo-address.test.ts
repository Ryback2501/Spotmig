import { expect, it } from 'vitest'

import { demoAddress } from '../src/demo-address.ts'

it.each([
  ['', { kind: 'no-demo' }],
  ['?problem=same-account', { kind: 'no-demo' }],
  ['?demo', { kind: 'demo', problem: null, libraryName: null }],
  ['?demo&problem=same-account', { kind: 'demo', problem: 'same-account', libraryName: null }],
  ['?demo&problem=changing', { kind: 'demo', problem: 'changing', libraryName: null }],
  ['?demo&problem=unavailable', { kind: 'demo', problem: 'unavailable', libraryName: null }],
  ['?demo&problem=rate-limit', { kind: 'demo', problem: 'rate-limit', libraryName: null }],
  [
    '?demo&problem=rate-limit-repeated',
    { kind: 'demo', problem: 'rate-limit-repeated', libraryName: null },
  ],
  ['?demo&problem=quota', { kind: 'demo', problem: 'quota', libraryName: null }],
  ['?demo&problem=quota-unknown', { kind: 'demo', problem: 'quota-unknown', libraryName: null }],
  ['?demo&problem=connection', { kind: 'demo', problem: 'connection', libraryName: null }],
  ['?demo&problem=forbidden', { kind: 'demo', problem: 'forbidden', libraryName: null }],
  ['?demo&problem=sign-in', { kind: 'demo', problem: 'sign-in', libraryName: null }],
  ['?demo&problem=suspended', { kind: 'demo', problem: 'suspended', libraryName: null }],
  ['?demo&problem=error', { kind: 'demo', problem: 'error', libraryName: null }],
  ['?demo&problem=regional', { kind: 'demo', problem: 'regional', libraryName: null }],
  ['?demo&problem=refused-item', { kind: 'demo', problem: 'refused-item', libraryName: null }],
  ['?demo&problem=not-available', { kind: 'demo', problem: 'not-available', libraryName: null }],
  ['?demo&problem=no-locks', { kind: 'demo', problem: 'no-locks', libraryName: null }],
  ['?demo&problem=no-wake-lock', { kind: 'demo', problem: 'no-wake-lock', libraryName: null }],
  ['?demo&problem=no-persistence', { kind: 'demo', problem: 'no-persistence', libraryName: null }],
  ['?demo&problem=newer-job', { kind: 'demo', problem: 'newer-job', libraryName: null }],
  ['?demo&problem=no-storage', { kind: 'demo', problem: 'no-storage', libraryName: null }],
  ['?demo&problem=nonsense', { kind: 'unknown-problem', problemName: 'nonsense' }],
  ['?demo&problem=', { kind: 'unknown-problem', problemName: '' }],
  ['?library=large', { kind: 'no-demo' }],
  ['?demo&library=large', { kind: 'demo', problem: null, libraryName: 'large' }],
  ['?demo&library=huge', { kind: 'unknown-library', libraryName: 'huge' }],
])('reads the address %j', (search, address) => {
  expect(demoAddress(new URLSearchParams(search))).toEqual(address)
})
