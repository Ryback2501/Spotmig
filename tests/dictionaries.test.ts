import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

import ts from 'typescript'
import { expect, it } from 'vitest'

const SPANISH_PATH = resolve('src/i18n/spanish.ts')
const COMPILER_OPTIONS: ts.CompilerOptions = {
  strict: true,
  noEmit: true,
  allowImportingTsExtensions: true,
  module: ts.ModuleKind.ESNext,
  moduleResolution: ts.ModuleResolutionKind.Bundler,
  target: ts.ScriptTarget.ES2023,
  types: [],
}

function typeErrorsWith(spanishText: string): readonly string[] {
  const host = ts.createCompilerHost(COMPILER_OPTIONS)
  const readFile = host.readFile.bind(host)
  host.readFile = (path) => (resolve(path) === SPANISH_PATH ? spanishText : readFile(path))
  const program = ts.createProgram([SPANISH_PATH], COMPILER_OPTIONS, host)
  return ts
    .getPreEmitDiagnostics(program)
    .map(({ messageText }) => ts.flattenDiagnosticMessageText(messageText, ' '))
}

it('fails the type check and names the text that the Spanish dictionary lacks', () => {
  const spanishText = readFileSync(SPANISH_PATH, 'utf8')
  const shortenedText = spanishText.replace(/^ {2}'step\.connect': .*\n/m, '')

  expect(typeErrorsWith(spanishText)).toEqual([])
  expect(typeErrorsWith(shortenedText)).toEqual([expect.stringContaining('step.connect')])
})
