import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { simulationReport } from '../scripts/sim/simulation.ts'

let folder: string

beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), 'snapshot-export-'))
})

afterEach(() => {
  rmSync(folder, { recursive: true, force: true })
})

async function exportedText(fileName: string, ...options: readonly string[]): Promise<string> {
  const file = join(folder, fileName)
  await simulationReport(['snapshot', '--export', file, ...options])
  return readFileSync(file, 'utf8')
}

describe('sim snapshot --export', () => {
  it('writes the account, the playlists and the categories in their stated form', async () => {
    const snapshot: unknown = JSON.parse(await exportedText('snapshot.json'))

    expect(snapshot).toMatchObject({
      account: { accountId: 'demo-source-account', userId: 'source' },
      playlists: [
        { kind: 'to-copy', playlist: { name: 'Road trip' } },
        { kind: 'to-copy', playlist: { name: 'Short list' } },
        { kind: 'to-copy', playlist: { name: 'Focus' } },
        { kind: 'to-follow', playlist: { name: "Friends' mix" } },
        { kind: 'to-follow', playlist: { name: 'Team jams' } },
      ],
      categories: {
        likedSongs: { status: 'complete' },
        albums: { status: 'complete' },
        artists: { status: 'complete' },
        followedPlaylists: { status: 'complete' },
        podcasts: { status: 'complete' },
        episodes: { status: 'complete' },
        audiobooks: { status: 'complete' },
      },
    })
  })

  it('writes every entry with its fields', async () => {
    const { playlists, categories } = JSON.parse(await exportedText('snapshot.json'))

    expect(playlists[0].entries).toHaveLength(250)
    expect(playlists[0].entries[120]).toEqual({
      position: 120,
      item: expect.objectContaining({ type: 'track', name: 'Kitchen Recording' }),
      skipReason: 'local-file',
    })
    expect(categories.likedSongs.entries).toHaveLength(120)
    expect(categories.likedSongs.entries[30]).toEqual({
      position: 30,
      item: null,
      skipReason: 'unavailable',
      addedAt: expect.any(String),
    })
    expect(categories.audiobooks.entries[0]).toMatchObject({
      item: { artists: [expect.any(String)] },
      addedAt: null,
    })
    expect(categories.albums.entries[0]).toMatchObject({ item: { coverUrl: expect.any(String) } })
  })

  it('writes as many entries as each playlist and category has', async () => {
    const { playlists, categories } = JSON.parse(await exportedText('snapshot.json'))

    expect(playlists.map(({ entries }: { entries?: unknown[] }) => entries?.length)).toEqual([
      250,
      5,
      12,
      undefined,
      undefined,
    ])
    expect(categories).toMatchObject({
      likedSongs: { entries: { length: 120 } },
      albums: { entries: { length: 30 } },
      artists: { entries: { length: 60 } },
      followedPlaylists: { entries: { length: 2 } },
      podcasts: { entries: { length: 5 } },
      episodes: { entries: { length: 10 } },
      audiobooks: { entries: { length: 4 } },
    })
  })

  it('writes a skipped playlist with its reason and no entries', async () => {
    const changing = ['--change-during-read', 'Road trip', '--changes', '5']

    const { playlists } = JSON.parse(await exportedText('snapshot.json', ...changing))

    expect(playlists[0]).toEqual({
      kind: 'skipped',
      playlist: expect.objectContaining({ name: 'Road trip' }),
      reason: 'source-changing',
    })
  })

  it('writes an unavailable category with no entries', async () => {
    const text = await exportedText('snapshot.json', '--unavailable', 'audiobooks:403')

    expect(JSON.parse(text)).toMatchObject({
      categories: { audiobooks: { status: 'unavailable', entries: [] } },
    })
  })

  it('never writes a token', async () => {
    expect(await exportedText('snapshot.json')).not.toContain('fake-token-')
  })

  it('names the file it wrote after the report', async () => {
    const file = join(folder, 'snapshot.json')

    expect(await simulationReport(['snapshot', '--export', file])).toBe(
      `${await simulationReport(['snapshot'])}\nSnapshot exported to ${file}`,
    )
  })

  it('replaces the file when it already exists', async () => {
    const changing = ['--change-during-read', 'Road trip', '--changes', '5']
    const plain = await exportedText('plain.json')

    await exportedText('snapshot.json', ...changing)

    expect(await exportedText('snapshot.json')).toBe(plain)
  })

  it('names the file and the cause when it cannot be written', async () => {
    const file = join(folder, 'missing', 'snapshot.json')

    const report = simulationReport(['snapshot', '--export', file])

    await expect(report).rejects.toThrow(file)
    await expect(report).rejects.toThrow(/no such file or directory/)
  })

  it.each(['4', '12', '15'])(
    'writes the same file when interrupted at %s',
    async (requestNumber) => {
      const interrupted = await exportedText('interrupted.json', '--interrupt-at', requestNumber)

      expect(interrupted).toBe(await exportedText('plain.json'))
    },
  )
})
