import { parseArgs } from 'node:util'

const CATEGORY_PATHS: ReadonlyMap<string, string> = new Map([
  ['podcasts', '/me/shows'],
  ['episodes', '/me/episodes'],
  ['audiobooks', '/me/audiobooks'],
])
const REFUSED_STATUSES: readonly string[] = ['403', '404']

interface RefusedRead {
  readonly path: string
  readonly status: number
}

export interface SnapshotOptions {
  readonly shownPlaylistName: string | undefined
  readonly logsRequests: boolean
  readonly changingPlaylistName: string | undefined
  readonly changes: number
  readonly lastRequestNumber: number
  readonly refusedRead: RefusedRead | undefined
  readonly exportFile: string | undefined
}

function wholeNumber(text: string, optionName: string): number {
  if (!/^[1-9]\d*$/.test(text)) {
    throw new Error(`${optionName} needs a whole number from 1, not "${text}"`)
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

export function snapshotOptions(commandLine: readonly string[]): SnapshotOptions {
  const { values } = parseArgs({
    args: [...commandLine],
    options: {
      show: { type: 'string' },
      'log-requests': { type: 'boolean', default: false },
      'change-during-read': { type: 'string' },
      changes: { type: 'string', default: '1' },
      'interrupt-at': { type: 'string' },
      unavailable: { type: 'string' },
      export: { type: 'string' },
    },
  })
  const { 'interrupt-at': interruptAt, unavailable } = values
  return {
    shownPlaylistName: values.show,
    logsRequests: values['log-requests'],
    changingPlaylistName: values['change-during-read'],
    changes: wholeNumber(values.changes, '--changes'),
    lastRequestNumber:
      interruptAt === undefined ? Infinity : wholeNumber(interruptAt, '--interrupt-at'),
    refusedRead: unavailable === undefined ? undefined : refusedRead(unavailable),
    exportFile: values.export,
  }
}
