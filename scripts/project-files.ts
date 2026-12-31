import { execFileSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { join } from 'node:path'

import { hasCheckedExtension } from './file-comments.ts'

const EXEMPT_DIRECTORY = '.github/workflows/'

function filesGitWouldTrack(directory: string): readonly string[] {
  const listing = execFileSync(
    'git',
    ['ls-files', '-z', '--cached', '--others', '--exclude-standard'],
    { cwd: directory, encoding: 'utf8' },
  )
  return listing.split('\0').filter((path) => path !== '')
}

export function projectFiles(directory: string): readonly string[] {
  return filesGitWouldTrack(directory)
    .filter((path) => hasCheckedExtension(path) && !path.startsWith(EXEMPT_DIRECTORY))
    .filter((path) => existsSync(join(directory, path)))
    .toSorted()
}
