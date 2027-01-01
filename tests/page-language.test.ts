import { describe, expect, it, vi } from 'vitest'

import { isLanguage, preferredLanguage } from '../src/i18n/language.ts'
import { PageLanguage } from '../src/i18n/page-language.ts'
import { LanguageStorage } from '../src/storage/language-storage.ts'

function storageWith(texts: Readonly<Record<string, string>>): Storage {
  const textByKey = new Map(Object.entries(texts))
  return {
    length: textByKey.size,
    key: (index) => [...textByKey.keys()][index] ?? null,
    getItem: (key) => textByKey.get(key) ?? null,
    setItem: (key, text) => void textByKey.set(key, text),
    removeItem: (key) => void textByKey.delete(key),
    clear: () => {
      textByKey.clear()
    },
  }
}

function refusedStorage(): Storage {
  throw new DOMException('storage is blocked', 'SecurityError')
}

describe('preferredLanguage', () => {
  it.each([
    [['es'], 'es'],
    [['es-MX', 'en'], 'es'],
    [['ES-419'], 'es'],
    [['fr-FR', 'es'], 'en'],
    [['en-GB', 'es'], 'en'],
    [['est'], 'en'],
    [[], 'en'],
  ])('for a browser that prefers %j is %s', (browserLanguages, language) => {
    expect(preferredLanguage(browserLanguages)).toBe(language)
  })
})

describe('isLanguage', () => {
  it('accepts only the languages of the page', () => {
    expect(['es', 'en', 'fr', '', null].filter(isLanguage)).toEqual(['es', 'en'])
  })
})

describe('LanguageStorage', () => {
  it('keeps the chosen language under the name of the app', () => {
    const storage = storageWith({})
    const languageStorage = new LanguageStorage(() => storage)

    languageStorage.saveLanguage('es')

    expect(storage.getItem('spotmig:language')).toBe('es')
    expect(languageStorage.language()).toBe('es')
  })

  it.each([[{}], [{ 'spotmig:language': 'fr' }]])('has no language in %j', (texts) => {
    expect(new LanguageStorage(() => storageWith(texts)).language()).toBeNull()
  })

  it.each([
    ['refuses to store', refusedStorage],
    ['has no storage', () => null],
  ])('goes on when the browser %s', (_name, openStorage) => {
    const languageStorage = new LanguageStorage(openStorage)

    languageStorage.saveLanguage('es')

    expect(languageStorage.language()).toBeNull()
  })

  it('does not hide any other error', () => {
    const languageStorage = new LanguageStorage(() => {
      throw new TypeError('a mistake in the code')
    })

    expect(() => languageStorage.language()).toThrow('a mistake in the code')
    expect(() => {
      languageStorage.saveLanguage('es')
    }).toThrow('a mistake in the code')
  })
})

describe('PageLanguage', () => {
  it('tells its followers the language at once, and every new one', () => {
    const storage = storageWith({})
    const pageLanguage = new PageLanguage('en', new LanguageStorage(() => storage))
    const follower = vi.fn(() => pageLanguage.text('step.connect'))

    pageLanguage.follow(follower)
    pageLanguage.choose('es')

    expect(follower.mock.results.map(({ value }) => value)).toEqual(['Connect', 'Conexión'])
    expect(pageLanguage.language()).toBe('es')
    expect(storage.getItem('spotmig:language')).toBe('es')
  })

  it('puts values into a text', () => {
    const pageLanguage = new PageLanguage('en', new LanguageStorage(() => null))

    expect(pageLanguage.text('connect.connected', { name: '$& {id}', id: 'source' })).toBe(
      'Connected: $& {id} (source)',
    )
  })

  it.each([
    ['en', '1,234', '37%'],
    ['es', '1.234', '37\u00a0%'],
  ] as const)('writes numbers as in %s', (language, number, percentage) => {
    const pageLanguage = new PageLanguage(language, new LanguageStorage(() => null))

    expect(pageLanguage.numberText(1234)).toBe(number)
    expect(pageLanguage.percentageText(37)).toBe(percentage)
  })

  it.each([
    ['en', 'Jan 31, 2027, 2:05:09 PM'],
    ['es', '31 ene 2027, 14:05:09'],
  ] as const)('writes a date and time as in %s', (language, dateTime) => {
    const pageLanguage = new PageLanguage(language, new LanguageStorage(() => null))

    const dateTimeText = pageLanguage.dateTimeText(new Date(2027, 0, 31, 14, 5, 9).getTime())

    expect(dateTimeText.replaceAll(/\s/g, ' ')).toBe(dateTime)
  })

  it.each([
    ['en', '0 items', '1 item', '1,234 items', '1,000,000 items'],
    ['es', '0 elementos', '1 elemento', '1.234 elementos', '1.000.000 elementos'],
  ] as const)('counts one and many in %s', (language, none, one, many, million) => {
    const pageLanguage = new PageLanguage(language, new LanguageStorage(() => null))

    expect(pageLanguage.countText('count.items', 0)).toBe(none)
    expect(pageLanguage.countText('count.items', 1)).toBe(one)
    expect(pageLanguage.countText('count.items', 1234)).toBe(many)
    expect(pageLanguage.countText('count.items', 1_000_000)).toBe(million)
  })

  it.each([
    ['en', 'About 1 request to Spotify', 'About 26 requests to Spotify'],
    ['es', 'Aproximadamente 1 petición a Spotify', 'Aproximadamente 26 peticiones a Spotify'],
  ] as const)('estimates one request and many in %s', (language, one, many) => {
    const pageLanguage = new PageLanguage(language, new LanguageStorage(() => null))
    const estimateText = (count: number): string =>
      pageLanguage.text('review.requests', {
        requests: pageLanguage.countText('count.requests', count),
      })

    expect(estimateText(1)).toBe(one)
    expect(estimateText(26)).toBe(many)
  })
})
