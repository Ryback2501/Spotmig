const CATEGORY_PATHS: ReadonlyMap<string, string> = new Map([
  ['podcasts', '/me/shows'],
  ['episodes', '/me/episodes'],
  ['audiobooks', '/me/audiobooks'],
])
const REFUSED_STATUSES: readonly string[] = ['403', '404']

export const READING_OPTIONS = {
  'log-requests': { type: 'boolean', default: false },
  'change-during-read': { type: 'string' },
  changes: { type: 'string', default: '1' },
  unavailable: { type: 'string' },
} as const

export interface ReadingValues {
  readonly 'log-requests': boolean
  readonly 'change-during-read'?: string | undefined
  readonly changes: string
  readonly unavailable?: string | undefined
}

interface RefusedRead {
  readonly path: string
  readonly status: number
}

export interface ReadingOptions {
  readonly logsRequests: boolean
  readonly changingPlaylistName: string | undefined
  readonly changes: number
  readonly refusedRead: RefusedRead | undefined
}

export function wholeNumber(text: string, optionName: string, minimum = 1): number {
  if (!/^(?:0|[1-9]\d*)$/.test(text) || Number(text) < minimum) {
    throw new Error(`${optionName} needs a whole number from ${minimum}, not "${text}"`)
  }
  return Number(text)
}

function refusedRead(text: string): RefusedRead {
  const [categoryName = '', status = '', ...extraParts] = text.split(':')
  const path = CATEGORY_PATHS.get(categoryName)
  const isKnownStatus = REFUSED_STATUSES.includes(status)
  if (path === undefined || !isKnownStatus || extraParts.length > 0) {
    const expected = `<${[...CATEGORY_PATHS.keys()].join('|')}>:<${REFUSED_STATUSES.join('|')}>`
    throw new Error(`--unavailable needs ${expected}, not "${text}"`)
  }
  return { path, status: Number(status) }
}

export function readingOptions(values: ReadingValues): ReadingOptions {
  const { unavailable } = values
  return {
    logsRequests: values['log-requests'],
    changingPlaylistName: values['change-during-read'],
    changes: wholeNumber(values.changes, '--changes'),
    refusedRead: unavailable === undefined ? undefined : refusedRead(unavailable),
  }
}
