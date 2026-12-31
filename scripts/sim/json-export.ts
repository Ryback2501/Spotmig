import { writeFile } from 'node:fs/promises'

export async function exportJson(value: unknown, file: string, subject: string): Promise<void> {
  try {
    await writeFile(file, `${JSON.stringify(value, null, 2)}\n`)
  } catch (error) {
    const cause = error instanceof Error ? error.message : String(error)
    throw new Error(`the ${subject} could not be written to ${file}: ${cause}`, { cause: error })
  }
}
