import { createHash } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'
import { join, relative, sep } from 'node:path'

import { build } from 'vite'

import type { BuiltFile } from '../src/sw/app-files.ts'

const OUTPUT_DIRECTORY = 'dist'
const SERVICE_WORKER_NAME = 'service-worker.js'
const BUILD_ID_LENGTH = 16

function appFileNames(): readonly string[] {
  return readdirSync(OUTPUT_DIRECTORY, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map(({ parentPath, name }) => relative(OUTPUT_DIRECTORY, join(parentPath, name)))
    .map((path) => path.split(sep).join('/'))
    .filter((name) => name !== SERVICE_WORKER_NAME)
    .toSorted()
}

function sha256(contents: string | Buffer): Buffer {
  return createHash('sha256').update(contents).digest()
}

function builtFile(name: string): BuiltFile {
  const contents = readFileSync(join(OUTPUT_DIRECTORY, name))
  return { name, integrity: `sha256-${sha256(contents).toString('base64')}` }
}

const appFiles = JSON.stringify(appFileNames().map(builtFile))
await build({
  configFile: false,
  define: {
    APP_FILES: appFiles,
    APP_BUILD_ID: JSON.stringify(sha256(appFiles).toString('hex').slice(0, BUILD_ID_LENGTH)),
  },
  build: {
    outDir: OUTPUT_DIRECTORY,
    emptyOutDir: false,
    rolldownOptions: {
      input: 'src/sw/service-worker.ts',
      output: { format: 'iife', entryFileNames: SERVICE_WORKER_NAME },
    },
  },
})
