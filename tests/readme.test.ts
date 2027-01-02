import { readdirSync, readFileSync } from 'node:fs'

import { expect, it } from 'vitest'

import { simulationReport } from '../scripts/sim/simulation.ts'
import { DEMO_PROBLEMS } from '../src/fake/demo-problems.ts'
import { ENGLISH } from '../src/i18n/english.ts'

const README = readFileSync('README.md', 'utf8')
const CODE_SPAN = /`[^`]*`/g
const PAGE_TEXT = /(?<!\w)_([^_]+)_(?!\w)/g
const STORAGE_NAME = /['`](spotmig(?::[a-z-]+)*)/g

function part(heading: string): string {
  const [, text] = README.split(new RegExp(`^## ${heading}$`, 'm'))
  if (text === undefined) {
    throw new Error(`the README has no part called "${heading}"`)
  }
  return text.split(/^## /m)[0] ?? ''
}

function firstGroups(text: string, pattern: RegExp): readonly string[] {
  return [...text.matchAll(pattern)].flatMap(([, group]) => group ?? [])
}

function pageTexts(text: string): readonly string[] {
  return firstGroups(text.replace(CODE_SPAN, '').replace(/\s+/g, ' '), PAGE_TEXT)
}

function storageNames(): readonly string[] {
  const storageFiles = readdirSync('src/storage').map((name) => `src/storage/${name}`)
  return ['src/app.ts', ...storageFiles].flatMap((path) =>
    firstGroups(readFileSync(path, 'utf8'), STORAGE_NAME),
  )
}

it('names only texts that the page really shows', () => {
  const shownTexts = new Set<string>(Object.values(ENGLISH))

  const unknownTexts = pageTexts(README).filter((text) => !shownTexts.has(text))

  expect(unknownTexts).toEqual([])
})

it('leads through the setup with the buttons of the page, in their order', () => {
  expect(pageTexts(part('Set it up'))).toEqual([
    'Open the dashboard',
    'Copy the Redirect URI',
    'Client ID of your Spotify app',
    'Continue',
    'Connect the source account',
    'Connect the destination account',
  ])
})

it('leads through the first real run with the buttons of the page, in their order', () => {
  expect(pageTexts(part('Your first real run'))).toEqual([
    'Take the snapshot',
    'Continue to the review',
    'Try a small one first',
    'Choose only this playlist',
    'Start the migration',
    'Checked: every copied entry matches',
    'Migrate the rest',
    'Start again with a new snapshot',
  ])
})

it('says that everything the review offers is migrated', () => {
  const migratedPart = part('What is migrated')
  const categories = Object.entries(ENGLISH)
    .filter(([key]) => key.startsWith('category.'))
    .map(([, name]) => name)

  const missingCategories = categories.filter((name) => !migratedPart.includes(`**${name}**`))

  expect(categories).toHaveLength(7)
  expect(missingCategories).toEqual([])
})

it.each([
  'Playlist folders',
  'Custom covers',
  'Listening history',
  'Listening progress',
  'Local files',
])('names as not migrated: %s', (name) => {
  expect(part('What is not migrated')).toContain(`**${name}**`)
})

it('names the variable that the release workflow reads before it publishes', () => {
  expect(readFileSync('.github/workflows/release.yml', 'utf8')).toContain(
    "if: vars.PAGES_DEPLOY_ENABLED == 'true'",
  )
  expect(part('Publish your own copy')).toContain('`PAGES_DEPLOY_ENABLED`')
})

it('gives a way to check everything that is not verified', () => {
  const [, , ...rows] = part('Not verified yet')
    .split('\n')
    .filter((line) => line.startsWith('|'))

  const incompleteRows = rows.filter((row) => !/^\| \S.* \| \S.* \|$/.test(row))

  expect(rows.join()).toMatch(/Signing in from the installed app on Android .*on an iPhone or iPad/)
  expect(incompleteRows).toEqual([])
})

it('says every place where the browser keeps data', () => {
  const privacyPart = part('Privacy')

  const missingNames = storageNames().filter((name) => !privacyPart.includes(`\`${name}`))

  expect(storageNames()).toContain('spotmig:client-id')
  expect(missingNames).toEqual([])
})

it('describes every problem of the demo', () => {
  const missingProblems = DEMO_PROBLEMS.filter(
    (problem) => !part('Development').includes(`| \`${problem}\``),
  )

  expect(missingProblems).toEqual([])
})

it('names only commands that exist', () => {
  const { scripts }: { scripts: Record<string, string> } = JSON.parse(
    readFileSync('package.json', 'utf8'),
  )

  const commands = firstGroups(README, /npm run ([\w:]+)/g)

  expect(commands).toContain('dev')
  expect(commands.filter((command) => !(command in scripts))).toEqual([])
})

it('describes every command of the simulator', async () => {
  const usage = await simulationReport(['help']).catch(String)
  const commands = usage.split('is one of ')[1]?.split(', ') ?? []

  const missingCommands = commands.filter((command) => !README.includes(`\n- \`${command}\` `))

  expect(commands).toContain('migrate')
  expect(missingCommands).toEqual([])
})
