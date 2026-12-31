import { execFileSync, spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { projectFiles } from '../scripts/project-files.ts'

const CHECK_COMMENTS_SCRIPT = fileURLToPath(
  new URL('../scripts/check-comments.ts', import.meta.url),
)

let repository: string

function writeProjectFile(path: string, source: string): void {
  const fullPath = join(repository, path)
  mkdirSync(dirname(fullPath), { recursive: true })
  writeFileSync(fullPath, source)
}

function runCheck(): { readonly status: number | null; readonly output: string } {
  const run = spawnSync(process.execPath, [CHECK_COMMENTS_SCRIPT], {
    cwd: repository,
    encoding: 'utf8',
  })
  return { status: run.status, output: run.stdout + run.stderr }
}

beforeEach(() => {
  repository = mkdtempSync(join(tmpdir(), 'comment-check-'))
  execFileSync('git', ['init', '--quiet'], { cwd: repository })
})

afterEach(() => {
  rmSync(repository, { recursive: true, force: true })
})

describe('projectFiles', () => {
  it('lists tracked and untracked files of the checked types, and no others', () => {
    writeProjectFile('src/tracked.ts', '')
    execFileSync('git', ['add', '.'], { cwd: repository })
    writeProjectFile('src/untracked file.css', '')
    writeProjectFile('README.md', '')

    expect(projectFiles(repository)).toEqual(['src/tracked.ts', 'src/untracked file.css'])
  })

  it('leaves out a tracked file that was deleted from disk', () => {
    writeProjectFile('src/kept.ts', '')
    writeProjectFile('src/deleted.ts', '')
    execFileSync('git', ['add', '.'], { cwd: repository })
    rmSync(join(repository, 'src/deleted.ts'))

    expect(projectFiles(repository)).toEqual(['src/kept.ts'])
  })

  it('leaves out files ignored by .gitignore and by .git/info/exclude', () => {
    writeProjectFile('.gitignore', 'node_modules/\ndist/\n')
    writeProjectFile('.git/info/exclude', 'local-only/\n')
    writeProjectFile('node_modules/a.js', '')
    writeProjectFile('dist/b.js', '')
    writeProjectFile('local-only/c.json', '')
    writeProjectFile('src/kept.ts', '')

    expect(projectFiles(repository)).toEqual(['src/kept.ts'])
  })

  it('leaves out everything in .github/workflows', () => {
    writeProjectFile('.github/workflows/ci-jobs.yml', '# comment\n')
    writeProjectFile('.github/workflows/helper.js', '// comment\n')
    writeProjectFile('.github/other.js', '')

    expect(projectFiles(repository)).toEqual(['.github/other.js'])
  })
})

describe('the comment check', () => {
  it('fails and names every comment as file:line', () => {
    writeProjectFile('src/main.ts', 'const a = 1\n// note\nexport { a }\n')
    writeProjectFile('index.html', '<!-- x -->\n')

    const { status, output } = runCheck()

    expect(status).toBe(1)
    expect(output).toContain('src/main.ts:2')
    expect(output).toContain('index.html:1')
  })

  it('passes when no project file has a comment', () => {
    writeProjectFile('src/main.ts', "export const a = 'https://example.com'\n")
    writeProjectFile('.github/workflows/ci-jobs.yml', '# comment\n')

    const { status, output } = runCheck()

    expect(status).toBe(0)
    expect(output).not.toContain('src/main.ts:')
  })
})
