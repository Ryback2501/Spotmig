import { simulatedSnapshot } from './simulated-snapshot.ts'
import { type Print, simulatedSpotify } from './simulated-spotify.ts'
import { exportSnapshot } from './snapshot-export.ts'
import { snapshotOptions } from './snapshot-options.ts'
import { entryLines, summaryLines } from './snapshot-report.ts'

export async function snapshotReport(commandLine: readonly string[]): Promise<string> {
  const { readingOptions, shownPlaylistName, lastRequestNumber, exportFile } =
    snapshotOptions(commandLine)
  const lines: string[] = []
  const print: Print = (line) => lines.push(line)
  const { httpClient } = simulatedSpotify(readingOptions, print)
  const snapshot = await simulatedSnapshot(httpClient, print, lastRequestNumber)
  lines.push(
    ...(shownPlaylistName === undefined
      ? summaryLines(snapshot)
      : entryLines(snapshot.playlists, shownPlaylistName)),
  )
  if (exportFile !== undefined) {
    await exportSnapshot(snapshot, exportFile)
    lines.push(`Snapshot exported to ${exportFile}`)
  }
  return lines.join('\n')
}
