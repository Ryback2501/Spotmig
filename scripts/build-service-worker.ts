import { createHash } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'
import { join, relative, sep } from 'node:path'

import { build } from 'vite'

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

function buildId(fileNames: readonly string[]): string {
  const hash = createHash('sha256')
  for (const name of fileNames) {
    hash.update(name).update(readFileSync(join(OUTPUT_DIRECTORY, name)))
  }
  return hash.digest('hex').slice(0, BUILD_ID_LENGTH)
}

const fileNames = appFileNames()
await build({
  configFile: false,
  define: {
    APP_FILE_NAMES: JSON.stringify(fileNames),
    APP_BUILD_ID: JSON.stringify(buildId(fileNames)),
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
