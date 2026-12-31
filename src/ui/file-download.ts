const DOWNLOAD_MILLISECONDS = 60_000

export function downloadJson(fileName: string, text: string): void {
  const fileUrl = URL.createObjectURL(new Blob([text], { type: 'application/json' }))
  const link = document.createElement('a')
  link.href = fileUrl
  link.download = fileName
  link.click()
  setTimeout(() => {
    URL.revokeObjectURL(fileUrl)
  }, DOWNLOAD_MILLISECONDS)
}
