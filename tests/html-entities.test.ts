import { expect, it } from 'vitest'

import { decodedHtmlEntities } from '../src/engine/html-entities.ts'

it.each([
  ['Rock &amp; roll', 'Rock & roll'],
  ['&lt;3 &quot;live&quot; &gt; studio', '<3 "live" > studio'],
  [
    'Friends&apos; mix, Friends&#39; mix, Friends&#x27; mix',
    "Friends' mix, Friends' mix, Friends' mix",
  ],
  ['&#127925;&#x1F3B5;', '🎵🎵'],
  ['&amp;lt;', '&lt;'],
  ['R&B, caf&eacute; &amp', 'R&B, caf&eacute; &amp'],
  ['&#1114112;&#x110000;', '&#1114112;&#x110000;'],
  ['', ''],
])('decodes "%s" to "%s"', (text, decodedText) => {
  expect(decodedHtmlEntities(text)).toBe(decodedText)
})
