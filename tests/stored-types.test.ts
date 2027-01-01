import { resolve } from 'node:path'

import ts from 'typescript'
import { describe, expect, it } from 'vitest'

import { savedJob } from '../scripts/sim/saved-job.ts'
import { storedTypeByRecordName } from '../scripts/sim/stored-types.ts'
import { SCHEMA_VERSION } from '../src/storage/stored-records.ts'

const currentTypes = storedTypeByRecordName()
const { typeByRecordName: savedTypes } = await savedJob(SCHEMA_VERSION)
const recordNames = [...new Set([...Object.keys(savedTypes), ...Object.keys(currentTypes)])]

interface SourceChange {
  readonly path: string
  readonly text: string
  readonly newText: string
}

function typesAfter({ path, text, newText }: SourceChange): typeof currentTypes {
  const compilerHost = ts.createCompilerHost({})
  const readFile = compilerHost.readFile.bind(compilerHost)
  compilerHost.readFile = (readPath) => {
    const source = readFile(readPath)
    return resolve(readPath) === resolve(path) ? source?.replace(text, newText) : source
  }
  return storedTypeByRecordName(compilerHost)
}

function changedNames(changedTypes: typeof currentTypes): readonly string[] {
  return Object.keys({ ...currentTypes, ...changedTypes }).filter(
    (name) => JSON.stringify(changedTypes[name]) !== JSON.stringify(currentTypes[name]),
  )
}

describe(`the stored data of version ${SCHEMA_VERSION}`, () => {
  it.each(recordNames)('keeps the record "%s" as it was saved', (name) => {
    expect(currentTypes[name]).toEqual(savedTypes[name])
  })
})

describe('the types of the stored records', () => {
  it.each([
    [
      'a field is added',
      {
        path: 'src/engine/addition-progress.ts',
        text: 'readonly confirmedCount: number',
        newText: 'readonly confirmedCount: number\n  readonly fieldOfThisTest: string',
      },
      ['addition-progress'],
    ],
    [
      'a field becomes optional',
      {
        path: 'src/engine/saving-progress.ts',
        text: 'readonly processedCount: number',
        newText: 'readonly processedCount?: number',
      },
      ['saving-progress'],
    ],
    [
      'one variant gets a field',
      {
        path: 'src/engine/category-result.ts',
        text: "{ readonly status: 'unavailable' }",
        newText: "{ readonly status: 'unavailable'; readonly fieldOfThisTest: string }",
      },
      ['category-result'],
    ],
    [
      'a record is added',
      {
        path: 'src/storage/stored-records.ts',
        text: 'readonly wait: Wait',
        newText: "readonly wait: Wait\n  readonly 'record-of-this-test': number",
      },
      ['record-of-this-test'],
    ],
    [
      'a field that two records share changes',
      {
        path: 'src/spotify/account-ids.ts',
        text: 'readonly userId: string',
        newText: 'readonly userId: number',
      },
      ['account-profile-by-role', 'snapshot-account-ids'],
    ],
  ])('differ for the right records when %s', (_change, sourceChange, names) => {
    expect(changedNames(typesAfter(sourceChange))).toEqual(names)
  })
})
