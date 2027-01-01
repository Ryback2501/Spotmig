import { expect, it } from 'vitest'

import type { UnmigratedItem } from '../src/engine/final-report.ts'
import { PageLanguage } from '../src/i18n/page-language.ts'
import { LanguageStorage } from '../src/storage/language-storage.ts'
import { verificationText } from '../src/ui/verification-text.ts'

const REFUSED_ITEM: UnmigratedItem = {
  position: 1,
  itemName: 'Golden River',
  reason: 'rejected-by-spotify',
}
const DIFFERING_ITEM: UnmigratedItem = {
  position: 2,
  itemName: 'Silent Mirror',
  reason: 'differs-in-destination',
}

it.each([
  [5, 0, [REFUSED_ITEM], 'Checked: every copied entry matches'],
  [1, 1, [], 'Checked: 1 entry matches, 1 is the same track in another regional version'],
  [1200, 0, [REFUSED_ITEM, DIFFERING_ITEM], 'Checked: 1,200 entries match, 1 is different'],
  [
    7,
    2,
    [DIFFERING_ITEM, DIFFERING_ITEM],
    'Checked: 7 entries match, 2 are the same track in another regional version, 2 are different',
  ],
])(
  'says what the check found: %i matches, %i regional versions',
  (matchCount, regionalCount, unmigratedItems, text) => {
    const pageLanguage = new PageLanguage('en', new LanguageStorage(() => localStorage))

    expect(verificationText({ matchCount, regionalCount }, unmigratedItems, pageLanguage)).toBe(
      text,
    )
  },
)
