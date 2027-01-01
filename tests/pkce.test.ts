import { expect, it } from 'vitest'

import { codeChallenge, randomText } from '../src/spotify/pkce.ts'

it('has the S256 challenge of the example in RFC 7636', async () => {
  expect(await codeChallenge('dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk')).toBe(
    'E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM',
  )
})

it('gives a different random text each time, in characters that an address allows', () => {
  const texts = Array.from({ length: 50 }, () => randomText())

  expect(new Set(texts).size).toBe(50)
  expect(texts.filter((text) => /^[A-Za-z0-9_-]{43}$/.test(text))).toHaveLength(50)
})
