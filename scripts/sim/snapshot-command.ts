import { simulatedSnapshot } from './simulated-snapshot.ts'
import { exportSnapshot } from './snapshot-export.ts'
import { snapshotOptions } from './snapshot-options.ts'
import { entryLines, summaryLines } from './snapshot-report.ts'

export async function snapshotReport(commandLine: readonly string[]): Promise<string> {
  const { reading, shownPlaylistName, lastRequestNumber, exportFile } = snapshotOptions(commandLine)
  const lines: string[] = []
  const snapshot = await simulatedSnapshot(reading, (line) => lines.push(line), lastRequestNumber)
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
