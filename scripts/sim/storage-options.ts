export const STORAGE_OPTIONS = {
  store: { type: 'string', default: 'memory' },
} as const

export const STORED_JOB_OPTIONS = {
  'dump-storage': { type: 'boolean', default: false },
  discard: { type: 'boolean', default: false },
  'seed-newer-job': { type: 'boolean', default: false },
} as const

export type StorageKind = 'memory' | 'indexeddb'

interface StoredJobValues {
  readonly store: string
  readonly 'dump-storage': boolean
  readonly discard: boolean
  readonly 'seed-newer-job': boolean
  readonly 'interrupt-at'?: string | undefined
}

export interface StoredJobOptions {
  readonly dumpsStorage: boolean
  readonly discardsJob: boolean
  readonly seedsNewerJob: boolean
}

export function storageKindFrom(text: string): StorageKind {
  if (text !== 'memory' && text !== 'indexeddb') {
    throw new Error(`--store needs memory or indexeddb, not "${text}"`)
  }
  return text
}

export function storedJobOptions(values: StoredJobValues): StoredJobOptions {
  const optionNames = ['dump-storage', 'discard', 'seed-newer-job'] as const
  const usedName = optionNames.find((name) => values[name])
  if (usedName !== undefined && storageKindFrom(values.store) !== 'indexeddb') {
    throw new Error(`--${usedName} needs --store indexeddb`)
  }
  if (values.discard && values['interrupt-at'] === undefined) {
    throw new Error('--discard needs --interrupt-at')
  }
  return {
    dumpsStorage: values['dump-storage'],
    discardsJob: values.discard,
    seedsNewerJob: values['seed-newer-job'],
  }
}
