import { expect, it } from 'vitest'

import { demoAddress } from '../src/demo-address.ts'

it.each([
  ['', { kind: 'no-demo' }],
  ['?problem=same-account', { kind: 'no-demo' }],
  ['?demo', { kind: 'demo', problem: null }],
  ['?demo&problem=same-account', { kind: 'demo', problem: 'same-account' }],
  ['?demo&problem=nonsense', { kind: 'unknown-problem', problemName: 'nonsense' }],
  ['?demo&problem=', { kind: 'unknown-problem', problemName: '' }],
])('reads the address %j', (search, address) => {
  expect(demoAddress(new URLSearchParams(search))).toEqual(address)
})
