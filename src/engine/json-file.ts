export type FileContent = 'snapshot' | 'report'

export function jsonFileName(content: FileContent, date: Date): string {
  const year = String(date.getFullYear())
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `spotmig-${content}-${year}-${month}-${day}.json`
}

export function jsonFileText(value: unknown): string {
  return `${JSON.stringify(value, null, 2)}\n`
}
